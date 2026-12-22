import type { Metadata } from "next";
import { format } from "date-fns";
import { FilePenLine } from "lucide-react";

import { registerUsageAction } from "@/actions/requisitions";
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
import { RequisitionStatus } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "使用登记 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "used") {
    return { tone: "success", text: "使用登记已完成" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.USAGE_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);

  const [issued, history] = await Promise.all([
    prisma.requisition.findMany({
      where: {
        applicantId: user.id,
        status: RequisitionStatus.ISSUED,
      },
      orderBy: { issuedAt: "desc" },
      select: {
        id: true,
        requisitionNo: true,
        quantity: true,
        unit: true,
        purpose: true,
        issuedAt: true,
        chemical: { select: { name: true } },
        batch: { select: { batchNo: true } },
      },
    }),
    prisma.usageRecord.findMany({
      where: { operatorId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        usedQuantity: true,
        returnedQuantity: true,
        usageDate: true,
        createdAt: true,
        requisition: {
          select: {
            requisitionNo: true,
            unit: true,
            chemical: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">使用登记</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          登记已领用化学品的实际使用量与剩余回库量；回库数量大于 0 时会在事务中回写批次库存并写入流水。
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

      <div className="space-y-4">
        {issued.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              当前没有已领用待使用的申请。
            </CardContent>
          </Card>
        ) : (
          issued.map((requisition) => (
            <Card key={requisition.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FilePenLine className="size-4" />
                  {requisition.chemical.name} · {requisition.batch.batchNo}
                </CardTitle>
                <CardDescription>
                  {requisition.requisitionNo} · 领用量{" "}
                  {requisition.quantity.toFixed(3)} {requisition.unit} ·
                  用途：{requisition.purpose}
                  {requisition.issuedAt
                    ? ` · 领用时间：${format(requisition.issuedAt, "yyyy-MM-dd HH:mm")}`
                    : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={registerUsageAction} className="space-y-4">
                  <input
                    type="hidden"
                    name="requisitionId"
                    value={requisition.id}
                  />
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor={`used-${requisition.id}`}>
                        实际使用量（{requisition.unit}）
                      </Label>
                      <Input
                        id={`used-${requisition.id}`}
                        name="usedQuantity"
                        type="number"
                        min="0"
                        step="0.001"
                        defaultValue={requisition.quantity.toFixed(3)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`returned-${requisition.id}`}>
                        回库量（{requisition.unit}）
                      </Label>
                      <Input
                        id={`returned-${requisition.id}`}
                        name="returnedQuantity"
                        type="number"
                        min="0"
                        step="0.001"
                        defaultValue="0.000"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`usage-date-${requisition.id}`}>
                        使用日期
                      </Label>
                      <Input
                        id={`usage-date-${requisition.id}`}
                        name="usageDate"
                        type="date"
                        defaultValue={today}
                        required
                      />
                    </div>
                    <div className="space-y-1.5 md:col-span-2 xl:col-span-1">
                      <Label htmlFor={`remark-${requisition.id}`}>
                        备注
                      </Label>
                      <Textarea
                        id={`remark-${requisition.id}`}
                        name="remark"
                        rows={1}
                        placeholder="可选"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit">提交使用登记</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>最近使用记录</CardTitle>
          <CardDescription>仅展示当前账号登记的使用记录。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  <TableHead>化学品</TableHead>
                  <TableHead>使用量</TableHead>
                  <TableHead>回库量</TableHead>
                  <TableHead>使用日期</TableHead>
                  <TableHead>登记时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无使用记录
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="font-mono text-xs">
                        {record.requisition.requisitionNo}
                      </TableCell>
                      <TableCell>
                        {record.requisition.chemical.name}
                      </TableCell>
                      <TableCell>
                        {record.usedQuantity.toFixed(3)}{" "}
                        {record.requisition.unit}
                      </TableCell>
                      <TableCell>
                        {record.returnedQuantity.toFixed(3)}{" "}
                        {record.requisition.unit}
                      </TableCell>
                      <TableCell>
                        {format(record.usageDate, "yyyy-MM-dd")}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(record.createdAt, "yyyy-MM-dd HH:mm")}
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
