import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  Boxes,
  ClipboardList,
  History,
  Recycle,
  SlidersHorizontal,
} from "lucide-react";

import { adjustBatchStockAction } from "@/actions/batches";
import { ActionToast } from "@/components/shared/action-toast";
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
import {
  BatchStatus,
  InventoryTxType,
  Role,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import type { ComputedWarningLevel } from "@/lib/domain/warning";
import {
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import { PERMISSIONS } from "@/lib/rbac";
import { getBatchDetail } from "@/lib/services/batch.service";
import {
  BATCH_STATUS_LABELS,
  INVENTORY_TX_TYPE_LABELS,
  REQUISITION_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
  WASTE_STATUS_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "批次详情 | 实验室危险化学品管理平台",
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

function warningVariant(level: ComputedWarningLevel) {
  if (level === "L3") return "destructive" as const;
  if (level === "L2") return "secondary" as const;
  return "outline" as const;
}

export default async function BatchDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.BATCH_READ);
  const { id } = await params;
  const query = await searchParams;
  const flash = getFlash(query.message, query.error);
  const canAdjust = user.role === Role.ADMIN;

  const batch = await getBatchDetail(id);
  if (!batch) {
    notFound();
  }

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
        <div className="space-y-1">
          <Link
            href="/batches"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回批次库存
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {batch.batchNo}
            </h1>
            <Badge variant="outline">
              {BATCH_STATUS_LABELS[batch.status]}
            </Badge>
            <Badge variant={warningVariant(batch.warningLevel)}>
              {WARNING_LEVEL_LABELS[batch.warningLevel]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            化学品：
            <Link
              href={`/chemicals/${batch.chemicalId}`}
              className="hover:underline"
            >
              {batch.chemicalName}（{batch.chemicalCode}）
            </Link>{" "}
            ·{" "}
            {HAZARD_LEVEL_LABELS[batch.chemicalHazardLevel]}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="size-4" />
              批次信息
            </CardTitle>
            <CardDescription>
              可用量以 availableQuantity 为唯一口径；库存调整只能通过下方调整表单完成。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">可用量 / 初始量</dt>
                <dd className="mt-1 text-sm">
                  {batch.availableQuantity} / {batch.initialQuantity}{" "}
                  {batch.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">单位</dt>
                <dd className="mt-1 text-sm">{batch.unit}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">保管人</dt>
                <dd className="mt-1 text-sm">
                  {batch.keeper
                    ? `${batch.keeper.name}（${batch.keeper.username}）`
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">有效期</dt>
                <dd className="mt-1 text-sm">
                  {format(batch.expiryDate, "yyyy-MM-dd")}（
                  {batch.remainingDays < 0
                    ? `已过期 ${Math.abs(batch.remainingDays)} 天`
                    : `剩余 ${batch.remainingDays} 天`}
                  ）
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">生产日期</dt>
                <dd className="mt-1 text-sm">
                  {batch.productionDate
                    ? format(batch.productionDate, "yyyy-MM-dd")
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">入库日期</dt>
                <dd className="mt-1 text-sm">
                  {format(batch.inboundDate, "yyyy-MM-dd HH:mm")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">供应商</dt>
                <dd className="mt-1 text-sm">{batch.supplier ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">库位</dt>
                <dd className="mt-1 text-sm">
                  {batch.storageLocation ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">化学品状态</dt>
                <dd className="mt-1 text-sm">
                  {batch.chemicalEnabled ? "启用" : "停用"}
                </dd>
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <dt className="text-xs text-muted-foreground">备注</dt>
                <dd className="mt-1 text-sm">{batch.remark ?? "-"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {canAdjust ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SlidersHorizontal className="size-4" />
                库存调整
              </CardTitle>
              <CardDescription>
                仅管理员可操作；必须填写原因，调整会写入库存流水与审计日志。
              </CardDescription>
            </CardHeader>
            <CardContent>
              {batch.status === BatchStatus.DISPOSED ? (
                <p className="text-sm text-muted-foreground">
                  已处置批次不能调整库存。
                </p>
              ) : (
                <form action={adjustBatchStockAction} className="space-y-4">
                  <input type="hidden" name="batchId" value={batch.id} />
                  <div className="space-y-1.5">
                    <Label htmlFor="adjust-delta">
                      调整数量（正数增加，负数减少）
                    </Label>
                    <Input
                      id="adjust-delta"
                      name="delta"
                      type="number"
                      step="0.001"
                      placeholder="如 0.500 或 -0.200"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adjust-reason">调整原因</Label>
                    <Textarea
                      id="adjust-reason"
                      name="reason"
                      rows={3}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    提交库存调整
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" />
            库存流水时间线
          </CardTitle>
          <CardDescription>
            每次入库、领用出库、回库与库存调整都会形成一条流水。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batch.transactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              暂无库存流水
            </p>
          ) : (
            <ol className="relative space-y-4 border-l border-border pl-6">
              {batch.transactions.map((transaction) => (
                <li key={transaction.id} className="relative">
                  <span
                    className={cn(
                      "absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-background",
                      transaction.type === InventoryTxType.ADJUST
                        ? "bg-amber-500"
                        : transaction.type === InventoryTxType.REQUISITION_OUT
                          ? "bg-destructive"
                          : "bg-primary",
                    )}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {INVENTORY_TX_TYPE_LABELS[transaction.type]}
                        </Badge>
                        <span
                          className={cn(
                            "font-mono text-sm font-medium",
                            Number(transaction.quantity) < 0
                              ? "text-destructive"
                              : "text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {Number(transaction.quantity) > 0 ? "+" : ""}
                          {transaction.quantity} {batch.unit}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        操作人：{transaction.operatorName}
                        {transaction.remark
                          ? ` · 备注：${transaction.remark}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <div>
                        余额 {transaction.balanceAfter} {batch.unit}
                      </div>
                      <div>
                        {format(transaction.createdAt, "yyyy-MM-dd HH:mm")}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="size-4" />
              关联领用记录
            </CardTitle>
            <CardDescription>
              共 {batch.requisitions.length} 条领用记录。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>申请单号</TableHead>
                    <TableHead>申请人</TableHead>
                    <TableHead>数量</TableHead>
                    <TableHead>状态</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batch.requisitions.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-8 text-center text-muted-foreground"
                      >
                        暂无领用记录
                      </TableCell>
                    </TableRow>
                  ) : (
                    batch.requisitions.map((requisition) => (
                      <TableRow key={requisition.id}>
                        <TableCell className="font-mono text-xs">
                          {requisition.requisitionNo}
                        </TableCell>
                        <TableCell>{requisition.applicantName}</TableCell>
                        <TableCell>
                          {requisition.quantity} {requisition.unit}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {REQUISITION_STATUS_LABELS[requisition.status]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Recycle className="size-4" />
              关联废液记录
            </CardTitle>
            <CardDescription>
              共 {batch.wasteRecords.length} 条废液记录。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>废液编号</TableHead>
                    <TableHead>名称</TableHead>
                    <TableHead>数量</TableHead>
                    <TableHead>状态</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batch.wasteRecords.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-8 text-center text-muted-foreground"
                      >
                        暂无废液记录
                      </TableCell>
                    </TableRow>
                  ) : (
                    batch.wasteRecords.map((waste) => (
                      <TableRow key={waste.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            href={`/waste/${waste.id}`}
                            className="hover:underline"
                          >
                            {waste.wasteNo}
                          </Link>
                        </TableCell>
                        <TableCell>{waste.chemicalName}</TableCell>
                        <TableCell>
                          {waste.quantity} {waste.unit}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {WASTE_STATUS_LABELS[waste.status]}
                          </Badge>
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
    </div>
  );
}
