import type { Metadata } from "next";
import { format, differenceInCalendarDays, startOfDay } from "date-fns";
import { Boxes, PackagePlus } from "lucide-react";

import { createBatchInboundAction } from "@/actions/batches";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { WarningLevel } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { BATCH_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "批次库存 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "inbound") {
    return { tone: "success", text: "批次入库成功" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function warningLevelFor(
  remainingDays: number,
  nearExpiryDays: number,
  criticalExpiryDays: number,
): WarningLevel | null {
  if (remainingDays < 0) {
    return WarningLevel.L3;
  }
  if (remainingDays <= criticalExpiryDays) {
    return WarningLevel.L2;
  }
  if (remainingDays <= nearExpiryDays) {
    return WarningLevel.L1;
  }
  return null;
}

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.BATCH_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canInbound = await hasPermission(user, PERMISSIONS.BATCH_INBOUND);

  const [chemicals, batches] = await Promise.all([
    canInbound
      ? prisma.chemical.findMany({
          where: { enabled: true },
          orderBy: { name: "asc" },
          select: { id: true, code: true, name: true, unit: true },
        })
      : Promise.resolve([]),
    prisma.batch.findMany({
      orderBy: [{ expiryDate: "asc" }, { batchNo: "asc" }],
      select: {
        id: true,
        batchNo: true,
        expiryDate: true,
        inboundDate: true,
        initialQuantity: true,
        availableQuantity: true,
        unit: true,
        storageLocation: true,
        status: true,
        chemical: {
          select: {
            name: true,
            code: true,
            nearExpiryDays: true,
            criticalExpiryDays: true,
          },
        },
      },
    }),
  ]);

  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">批次库存</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理批次入库、可用库存与批次级三级保质期预警；过期批次禁止领用与出库。
        </p>
      </div>

      {flash ? (
        <div
          role="alert"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            flash.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          {flash.text}
        </div>
      ) : null}

      {canInbound ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackagePlus className="size-4" />
              批次入库
            </CardTitle>
            <CardDescription>
              入库时会写入库存流水，并根据该化学品阈值生成 L1 / L2 预警。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createBatchInboundAction} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1.5 xl:col-span-2">
                  <Label htmlFor="batch-chemical">化学品</Label>
                  <select
                    id="batch-chemical"
                    name="chemicalId"
                    required
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  >
                    {chemicals.map((chemical) => (
                      <option key={chemical.id} value={chemical.id}>
                        {chemical.name}（{chemical.code}） / {chemical.unit}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-no">批次号</Label>
                  <Input id="batch-no" name="batchNo" placeholder="如：B-2026-01" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-quantity">入库数量</Label>
                  <Input id="batch-quantity" name="initialQuantity" type="number" min="0.001" step="0.001" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-production">生产日期</Label>
                  <Input id="batch-production" name="productionDate" type="date" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-expiry">有效期</Label>
                  <Input id="batch-expiry" name="expiryDate" type="date" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-inbound">入库日期</Label>
                  <Input id="batch-inbound" name="inboundDate" type="date" defaultValue={today} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-supplier">供应商</Label>
                  <Input id="batch-supplier" name="supplier" />
                </div>
                <div className="space-y-1.5 xl:col-span-2">
                  <Label htmlFor="batch-location">存放位置</Label>
                  <Input id="batch-location" name="storageLocation" placeholder="如：危化品柜 A-01" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="batch-remark">备注</Label>
                <Textarea id="batch-remark" name="remark" rows={2} />
              </div>
              <div className="flex justify-end">
                <Button type="submit">批次入库</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Boxes className="size-4" />
            批次列表
          </CardTitle>
          <CardDescription>共 {batches.length} 个批次。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>批次号</TableHead>
                  <TableHead>化学品</TableHead>
                  <TableHead>库存</TableHead>
                  <TableHead>有效期</TableHead>
                  <TableHead>剩余天数 / 预警</TableHead>
                  <TableHead>存放位置</TableHead>
                  <TableHead>状态</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无批次
                    </TableCell>
                  </TableRow>
                ) : (
                  batches.map((batch) => {
                    const remainingDays = differenceInCalendarDays(
                      batch.expiryDate,
                      startOfDay(new Date()),
                    );
                    const level = warningLevelFor(
                      remainingDays,
                      batch.chemical.nearExpiryDays,
                      batch.chemical.criticalExpiryDays,
                    );

                    return (
                      <TableRow key={batch.id}>
                        <TableCell className="font-mono text-xs">
                          {batch.batchNo}
                        </TableCell>
                        <TableCell>
                          <div>{batch.chemical.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {batch.chemical.code}
                          </div>
                        </TableCell>
                        <TableCell>
                          {batch.availableQuantity.toFixed(3)} /{" "}
                          {batch.initialQuantity.toFixed(3)} {batch.unit}
                        </TableCell>
                        <TableCell>
                          {format(batch.expiryDate, "yyyy-MM-dd")}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "text-sm",
                                remainingDays < 0 && "text-destructive",
                              )}
                            >
                              {remainingDays < 0
                                ? `已过期 ${Math.abs(remainingDays)} 天`
                                : `${remainingDays} 天`}
                            </span>
                            {level ? (
                              <Badge
                                variant={
                                  level === WarningLevel.L3
                                    ? "destructive"
                                    : level === WarningLevel.L2
                                      ? "secondary"
                                      : "outline"
                                }
                              >
                                {level}
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>{batch.storageLocation ?? "-"}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {BATCH_STATUS_LABELS[batch.status]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
