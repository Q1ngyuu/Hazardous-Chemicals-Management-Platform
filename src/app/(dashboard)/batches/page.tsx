import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { Boxes, PackagePlus, Search } from "lucide-react";

import { ActionToast } from "@/components/shared/action-toast";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BatchStatus,
  WarningLevel,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { listBatches } from "@/lib/services/batch.service";
import { BATCH_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "批次库存 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 8;
const WARNING_FILTERS = ["L1", "L2", "L3", "NONE"] as const;

type BatchFilters = {
  chemical: string;
  batchNo: string;
  status: string;
  warningLevel: string;
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "批次入库成功" };
  }
  if (message === "adjusted") {
    return { tone: "success", text: "库存调整已保存" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function buildHref(filters: BatchFilters, page: number): string {
  const query = new URLSearchParams();
  if (filters.chemical) query.set("chemical", filters.chemical);
  if (filters.batchNo) query.set("batchNo", filters.batchNo);
  if (filters.status) query.set("status", filters.status);
  if (filters.warningLevel) query.set("warningLevel", filters.warningLevel);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/batches?${suffix}` : "/batches";
}

function warningVariant(level: WarningLevel | null) {
  if (level === WarningLevel.L3) return "destructive" as const;
  if (level === WarningLevel.L2) return "secondary" as const;
  return "outline" as const;
}

const STATUS_VALUES = Object.values(BatchStatus);

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{
    chemical?: string;
    batchNo?: string;
    status?: string;
    warningLevel?: string;
    page?: string;
    message?: string;
    error?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.BATCH_READ);
  const params = await searchParams;
  const filters: BatchFilters = {
    chemical: params.chemical?.trim() ?? "",
    batchNo: params.batchNo?.trim() ?? "",
    status:
      params.status && STATUS_VALUES.includes(params.status as BatchStatus)
        ? params.status
        : "",
    warningLevel:
      params.warningLevel &&
      WARNING_FILTERS.includes(
        params.warningLevel as (typeof WARNING_FILTERS)[number],
      )
        ? params.warningLevel
        : "",
  };
  const requestedPage = Number(params.page ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const flash = getFlash(params.message, params.error);
  const canInbound = await hasPermission(user, PERMISSIONS.BATCH_INBOUND);

  const result = await listBatches({
    chemicalQuery: filters.chemical,
    batchNo: filters.batchNo,
    status: filters.status ? (filters.status as BatchStatus) : null,
    warningLevel: filters.warningLevel
      ? (filters.warningLevel as WarningLevel | "NONE")
      : null,
    page,
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="space-y-6">
      {flash ? (
        <ActionToast
          key={`${flash.tone}-${flash.text}`}
          tone={flash.tone}
          message={flash.text}
        />
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">批次库存</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            每次入库都会写入库存流水；可用量以 availableQuantity 为唯一口径。
          </p>
        </div>
        {canInbound ? (
          <Link
            href="/batches/new"
            className={cn(buttonVariants({}))}
          >
            <PackagePlus className="size-4" />
            批次入库
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Boxes className="size-4" />
            批次列表
          </CardTitle>
          <CardDescription>共 {result.total} 个批次。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input
                name="chemical"
                defaultValue={filters.chemical}
                placeholder="化学品名称/编码"
                className="pl-8"
              />
            </div>
            <Input
              name="batchNo"
              defaultValue={filters.batchNo}
              placeholder="批次号"
            />
            <select
              name="status"
              defaultValue={filters.status}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">全部状态</option>
              {Object.values(BatchStatus).map((status) => (
                <option key={status} value={status}>
                  {BATCH_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <select
              name="warningLevel"
              defaultValue={filters.warningLevel}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">全部预警级别</option>
              <option value="L1">L1</option>
              <option value="L2">L2</option>
              <option value="L3">L3</option>
              <option value="NONE">无预警</option>
            </select>
            <div className="flex gap-2">
              <button
                type="submit"
                className={cn(buttonVariants({ size: "sm" }))}
              >
                筛选
              </button>
              <Link
                href="/batches"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                重置
              </Link>
            </div>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>批次号</TableHead>
                  <TableHead>化学品</TableHead>
                  <TableHead>危险等级</TableHead>
                  <TableHead>可用量 / 初始量</TableHead>
                  <TableHead>单位</TableHead>
                  <TableHead>库位</TableHead>
                  <TableHead>有效期</TableHead>
                  <TableHead>剩余天数</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>预警</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      className="py-10 text-center text-muted-foreground"
                    >
                      未找到符合条件的批次
                    </TableCell>
                  </TableRow>
                ) : (
                  result.items.map((batch) => (
                    <TableRow key={batch.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          href={`/batches/${batch.id}`}
                          className="hover:underline"
                        >
                          {batch.batchNo}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{batch.chemicalName}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {batch.chemicalCode}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            batch.hazardLevel === "HIGH_RISK"
                              ? "destructive"
                              : batch.hazardLevel === "CONTROLLED"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {HAZARD_LEVEL_LABELS[batch.hazardLevel]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {batch.availableQuantity} / {batch.initialQuantity}
                      </TableCell>
                      <TableCell>{batch.unit}</TableCell>
                      <TableCell>{batch.storageLocation ?? "-"}</TableCell>
                      <TableCell>
                        {format(batch.expiryDate, "yyyy-MM-dd")}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            batch.remainingDays < 0 && "text-destructive",
                          )}
                        >
                          {batch.remainingDays < 0
                            ? `已过期 ${Math.abs(batch.remainingDays)} 天`
                            : `${batch.remainingDays} 天`}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {BATCH_STATUS_LABELS[batch.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {batch.warningLevel ? (
                          <Badge variant={warningVariant(batch.warningLevel)}>
                            {batch.warningLevel}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              第 {result.page} / {result.totalPages} 页，共 {result.total} 条
            </span>
            <div className="flex gap-2">
              {result.page > 1 ? (
                <Link
                  href={buildHref(filters, result.page - 1)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  上一页
                </Link>
              ) : null}
              {result.page < result.totalPages ? (
                <Link
                  href={buildHref(filters, result.page + 1)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  下一页
                </Link>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
