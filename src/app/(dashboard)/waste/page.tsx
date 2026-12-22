import type { Metadata } from "next";
import { format } from "date-fns";
import { Recycle } from "lucide-react";

import {
  advanceWasteAction,
  createWasteAction,
} from "@/actions/waste";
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
import { WasteStatus } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { WASTE_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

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

export default async function WastePage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.WASTE_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canCreate = await hasPermission(user, PERMISSIONS.WASTE_CREATE);
  const canManage = await hasPermission(user, PERMISSIONS.WASTE_MANAGE);

  const [wasteRecords, batches] = await Promise.all([
    prisma.wasteRecord.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        wasteNo: true,
        chemicalName: true,
        category: true,
        quantity: true,
        unit: true,
        container: true,
        generationDate: true,
        storageLocation: true,
        status: true,
        handoverDate: true,
        disposalCompany: true,
        disposalMethod: true,
        disposedAt: true,
        handler: { select: { name: true } },
      },
    }),
    canCreate
      ? prisma.batch.findMany({
          orderBy: { batchNo: "asc" },
          select: {
            id: true,
            batchNo: true,
            chemical: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">废液回收</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          记录废液产生、暂存、移交与处置全过程，形成可追溯的废液闭环。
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

      {canCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>废液登记</CardTitle>
            <CardDescription>
              登记后状态为“已产生”，由安全员或管理员依次推进暂存、移交与处置。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createWasteAction} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="waste-name">废液名称</Label>
                  <Input id="waste-name" name="chemicalName" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-category">废液类别</Label>
                  <Input id="waste-category" name="category" placeholder="如：含卤有机废液" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-quantity">数量</Label>
                  <Input id="waste-quantity" name="quantity" type="number" min="0.001" step="0.001" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-unit">单位</Label>
                  <Input id="waste-unit" name="unit" placeholder="L / kg" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-date">产生日期</Label>
                  <Input id="waste-date" name="generationDate" type="date" defaultValue={today} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-container">容器</Label>
                  <Input id="waste-container" name="container" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-location">暂存位置</Label>
                  <Input id="waste-location" name="storageLocation" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-batch">关联批次（可选）</Label>
                  <select
                    id="waste-batch"
                    name="batchId"
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  >
                    <option value="">不关联批次</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.chemical.name} / {batch.batchNo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="waste-remark">备注</Label>
                <Textarea id="waste-remark" name="remark" rows={2} />
              </div>
              <div className="flex justify-end">
                <Button type="submit">登记废液</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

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
                  <TableHead>名称 / 类别</TableHead>
                  <TableHead>数量</TableHead>
                  <TableHead>容器 / 位置</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>移交 / 处置信息</TableHead>
                  <TableHead>处理人</TableHead>
                  {canManage ? <TableHead>下一步</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {wasteRecords.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 8 : 7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无废液记录
                    </TableCell>
                  </TableRow>
                ) : (
                  wasteRecords.map((waste) => (
                    <TableRow key={waste.id}>
                      <TableCell className="font-mono text-xs">
                        {waste.wasteNo}
                        <div className="text-muted-foreground">
                          {format(waste.generationDate, "yyyy-MM-dd")}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{waste.chemicalName}</div>
                        <div className="text-xs text-muted-foreground">
                          {waste.category}
                        </div>
                      </TableCell>
                      <TableCell>
                        {waste.quantity.toFixed(3)} {waste.unit}
                      </TableCell>
                      <TableCell>
                        <div>{waste.container ?? "-"}</div>
                        <div className="text-xs text-muted-foreground">
                          {waste.storageLocation ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {WASTE_STATUS_LABELS[waste.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-56 text-xs text-muted-foreground">
                        {waste.handoverDate
                          ? `移交：${format(waste.handoverDate, "yyyy-MM-dd")} ${waste.disposalCompany ?? ""}`
                          : ""}
                        {waste.disposedAt
                          ? `处置：${format(waste.disposedAt, "yyyy-MM-dd")} ${waste.disposalMethod ?? ""}`
                          : ""}
                        {!waste.handoverDate && !waste.disposedAt ? "-" : ""}
                      </TableCell>
                      <TableCell>{waste.handler?.name ?? "-"}</TableCell>
                      {canManage ? (
                        <TableCell>
                          {waste.status === WasteStatus.GENERATED ? (
                            <form
                              action={advanceWasteAction}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input type="hidden" name="wasteId" value={waste.id} />
                              <Input
                                name="storageLocation"
                                placeholder="暂存位置"
                                className="h-7 w-28"
                              />
                              <Button type="submit" size="sm" variant="outline">
                                标记暂存
                              </Button>
                            </form>
                          ) : null}
                          {waste.status === WasteStatus.TEMP_STORED ? (
                            <form
                              action={advanceWasteAction}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input type="hidden" name="wasteId" value={waste.id} />
                              <Input
                                name="disposalCompany"
                                placeholder="处置单位"
                                className="h-7 w-28"
                              />
                              <Button type="submit" size="sm" variant="outline">
                                移交处置
                              </Button>
                            </form>
                          ) : null}
                          {waste.status === WasteStatus.HANDED_OVER ? (
                            <form
                              action={advanceWasteAction}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input type="hidden" name="wasteId" value={waste.id} />
                              <Input
                                name="disposalMethod"
                                placeholder="处置方式"
                                className="h-7 w-28"
                              />
                              <Button type="submit" size="sm">
                                确认处置
                              </Button>
                            </form>
                          ) : null}
                          {waste.status === WasteStatus.DISPOSED ? (
                            <span className="text-xs text-muted-foreground">
                              已完成
                            </span>
                          ) : null}
                        </TableCell>
                      ) : null}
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
