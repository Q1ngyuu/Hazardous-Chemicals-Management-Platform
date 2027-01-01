import type { Metadata } from "next";
import Link from "next/link";
import { endOfDay, format, isValid, parseISO, startOfDay } from "date-fns";
import { Plus, Recycle } from "lucide-react";

import { ActionToast } from "@/components/shared/action-toast";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { WasteStatusBadge } from "@/components/shared/status-badges";
import { TableEmpty } from "@/components/shared/table-states";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WasteStatus, type Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canViewAllWaste,
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { WASTE_STATUS_LABELS } from "@/lib/status-labels";
import { WASTE_CATEGORIES } from "@/lib/waste-labels";
import {
  dateTextParamSchema,
  filterTextParamSchema,
} from "@/lib/validators/query";

export const metadata: Metadata = {
  title: "废液回收 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "废液记录已登记" };
  }
  if (message === "advanced") {
    return { tone: "success", text: "废液状态已推进" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function parseDateFilter(value?: string): Date | null {
  if (!value) {
    return null;
  }
  const date = parseISO(value);
  return isValid(date) ? date : null;
}

export default async function WastePage({
  searchParams,
}: {
  searchParams: Promise<{
    message?: string;
    error?: string;
    status?: string;
    category?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.WASTE_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canCreate = await hasPermission(user, PERMISSIONS.WASTE_CREATE);
  const canViewAll = canViewAllWaste(user);

  const selectedStatus: WasteStatus | "PENDING" | null =
    params.status === "PENDING"
      ? "PENDING"
      : params.status &&
          Object.values(WasteStatus).includes(params.status as WasteStatus)
        ? (params.status as WasteStatus)
        : null;
  const selectedCategory = filterTextParamSchema.parse(params.category) ?? "";
  const fromDate = parseDateFilter(dateTextParamSchema.parse(params.from));
  const toDate = parseDateFilter(dateTextParamSchema.parse(params.to));

  const visibilityWhere: Prisma.WasteRecordWhereInput = canViewAll
    ? {}
    : {
        OR: [
          { createdById: user.id },
          { requisition: { applicantId: user.id } },
        ],
      };
  const and: Prisma.WasteRecordWhereInput[] = [];
  if (selectedStatus === "PENDING") {
    and.push({
      status: {
        in: [
          WasteStatus.GENERATED,
          WasteStatus.TEMP_STORED,
          WasteStatus.HANDED_OVER,
        ],
      },
    });
  } else if (selectedStatus) {
    and.push({ status: selectedStatus });
  }
  if (selectedCategory) {
    and.push({ category: selectedCategory });
  }
  if (fromDate || toDate) {
    and.push({
      generationDate: {
        ...(fromDate ? { gte: startOfDay(fromDate) } : {}),
        ...(toDate ? { lte: endOfDay(toDate) } : {}),
      },
    });
  }
  const where: Prisma.WasteRecordWhereInput = {
    AND: [visibilityWhere, ...and],
  };

  const [wasteRecords, categoryRows] = await Promise.all([
    prisma.wasteRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        wasteNo: true,
        chemicalName: true,
        category: true,
        quantity: true,
        unit: true,
        generationDate: true,
        storageLocation: true,
        status: true,
        creator: { select: { name: true } },
        batch: { select: { id: true, batchNo: true } },
        requisition: { select: { id: true, requisitionNo: true } },
      },
    }),
    prisma.wasteRecord.findMany({
      where: visibilityWhere,
      distinct: ["category"],
      orderBy: { category: "asc" },
      select: { category: true },
    }),
  ]);

  const categoryOptions = Array.from(
    new Set([
      ...WASTE_CATEGORIES,
      ...categoryRows.map((row) => row.category),
      ...(selectedCategory ? [selectedCategory] : []),
    ]),
  );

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
          <h1 className="text-2xl font-semibold tracking-tight">废液回收</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            记录废液产生、暂存、移交与处置全过程；安全员/管理员推进状态，创建者、教师及相关申请人可查看。
          </p>
        </div>
        {canCreate ? (
          <Link
            href="/waste/new"
            className={buttonVariants({ variant: "default" })}
          >
            <Plus className="size-4" />
            登记废液
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>筛选</CardTitle>
          <CardDescription>
            按状态、类别与产生日期筛选；学生查看本人创建或关联本人申请的记录。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-4 md:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="waste-filter-status">状态</Label>
              <select
                id="waste-filter-status"
                name="status"
                defaultValue={selectedStatus ?? ""}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部状态</option>
                <option value="PENDING">待处置（全部）</option>
                {Object.values(WasteStatus).map((status) => (
                  <option key={status} value={status}>
                    {WASTE_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="waste-filter-category">类别</Label>
              <select
                id="waste-filter-category"
                name="category"
                defaultValue={selectedCategory}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部类别</option>
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="waste-filter-from">产生日期从</Label>
              <Input
                id="waste-filter-from"
                name="from"
                type="date"
                defaultValue={params.from ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="waste-filter-to">产生日期到</Label>
              <Input
                id="waste-filter-to"
                name="to"
                type="date"
                defaultValue={params.to ?? ""}
              />
            </div>
            <div className="flex items-end gap-2">
              <FormSubmitButton pendingText="筛选中...">筛选</FormSubmitButton>
              <Link
                href="/waste"
                className={buttonVariants({ variant: "outline" })}
              >
                重置
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Recycle className="size-4" />
            废液记录
          </CardTitle>
          <CardDescription>共 {wasteRecords.length} 条记录。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>废液编号</TableHead>
                  <TableHead>化学品 / 类别</TableHead>
                  <TableHead>数量 / 单位</TableHead>
                  <TableHead>产生日期</TableHead>
                  <TableHead>暂存位置</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>关联批次 / 申请</TableHead>
                  <TableHead>创建者</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wasteRecords.length === 0 ? (
                  <TableEmpty colSpan={9}>
                    暂无可查看的废液记录
                  </TableEmpty>
                ) : (
                  wasteRecords.map((waste) => (
                    <TableRow key={waste.id}>
                      <TableCell className="font-mono text-xs">
                        {waste.wasteNo}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          {waste.chemicalName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {waste.category}
                        </div>
                      </TableCell>
                      <TableCell>
                        {waste.quantity.toFixed(3)} {waste.unit}
                      </TableCell>
                      <TableCell>
                        {format(waste.generationDate, "yyyy-MM-dd")}
                      </TableCell>
                      <TableCell>{waste.storageLocation ?? "-"}</TableCell>
                      <TableCell>
                        <WasteStatusBadge status={waste.status} />
                      </TableCell>
                      <TableCell className="text-xs">
                        {waste.batch ? (
                          <Link
                            href={`/batches/${waste.batch.id}`}
                            className="block hover:underline"
                          >
                            批次 {waste.batch.batchNo}
                          </Link>
                        ) : null}
                        {waste.requisition ? (
                          <Link
                            href={`/requisitions/${waste.requisition.id}`}
                            className="block hover:underline"
                          >
                            申请 {waste.requisition.requisitionNo}
                          </Link>
                        ) : null}
                        {!waste.batch && !waste.requisition ? "-" : null}
                      </TableCell>
                      <TableCell>{waste.creator?.name ?? "-"}</TableCell>
                      <TableCell>
                        <Link
                          href={`/waste/${waste.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          查看 / 处理
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
