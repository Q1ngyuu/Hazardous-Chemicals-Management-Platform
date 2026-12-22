import type { Metadata } from "next";
import { format, startOfDay } from "date-fns";
import { ClipboardList, Plus } from "lucide-react";

import {
  cancelRequisitionAction,
  createRequisitionAction,
} from "@/actions/requisitions";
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
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { REQUISITION_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "领用申请 | 实验室危险化学品管理平台",
};

const CANCELLABLE_STATUSES: RequisitionStatus[] = [
  RequisitionStatus.PENDING_TEACHER,
  RequisitionStatus.PENDING_SAFETY,
  RequisitionStatus.APPROVED,
];

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "领用申请已提交，已按当前审批链进入审批流程" };
  }
  if (message === "cancelled") {
    return { tone: "success", text: "领用申请已取消" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function statusVariant(status: RequisitionStatus) {
  if (status === RequisitionStatus.REJECTED) {
    return "destructive" as const;
  }
  if (
    status === RequisitionStatus.USED ||
    status === RequisitionStatus.APPROVED ||
    status === RequisitionStatus.ISSUED
  ) {
    return "default" as const;
  }
  return "secondary" as const;
}

export default async function RequisitionsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.REQUISITION_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);

  const [batches, requisitions] = await Promise.all([
    prisma.batch.findMany({
      where: {
        status: BatchStatus.IN_STOCK,
        availableQuantity: { gt: 0 },
        expiryDate: { gte: startOfDay(new Date()) },
        chemical: { enabled: true },
      },
      orderBy: [{ chemical: { name: "asc" } }, { batchNo: "asc" }],
      select: {
        id: true,
        batchNo: true,
        availableQuantity: true,
        unit: true,
        expiryDate: true,
        chemical: {
          select: { name: true, code: true, hazardLevel: true },
        },
      },
    }),
    prisma.requisition.findMany({
      where:
        user.role === Role.STUDENT ? { applicantId: user.id } : {},
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        requisitionNo: true,
        applicantId: true,
        quantity: true,
        unit: true,
        purpose: true,
        status: true,
        createdAt: true,
        applicant: { select: { name: true } },
        chemical: { select: { name: true } },
        batch: { select: { batchNo: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">领用申请</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          提交危险化学品领用申请并跟踪审批与领用状态。可用批次列表已自动排除过期、锁定和已耗尽批次。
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="size-4" />
            新建领用申请
          </CardTitle>
          <CardDescription>
            审批链由后台规则配置决定；提交后不能直接修改状态。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              当前没有可领用的批次。
            </p>
          ) : (
            <form action={createRequisitionAction} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1.5 xl:col-span-2">
                  <Label htmlFor="req-batch">领用批次</Label>
                  <select
                    id="req-batch"
                    name="batchId"
                    required
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.chemical.name}（{batch.chemical.code}） /{" "}
                        {batch.batchNo} / 可用{" "}
                        {batch.availableQuantity.toFixed(3)} {batch.unit} / 有效期至{" "}
                        {format(batch.expiryDate, "yyyy-MM-dd")}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-quantity">领用数量</Label>
                  <Input
                    id="req-quantity"
                    name="quantity"
                    type="number"
                    min="0.001"
                    step="0.001"
                    placeholder="0.500"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-return-date">预计归还日期</Label>
                  <Input
                    id="req-return-date"
                    name="expectedReturnDate"
                    type="date"
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="req-project">项目 / 实验名称</Label>
                  <Input
                    id="req-project"
                    name="projectName"
                    placeholder="如：分析化学实验"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-purpose">领用用途</Label>
                  <Textarea
                    id="req-purpose"
                    name="purpose"
                    rows={2}
                    placeholder="请说明具体用途"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit">提交领用申请</Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-4" />
            申请记录
          </CardTitle>
          <CardDescription>
            {user.role === Role.STUDENT ? "仅展示本人提交的申请。" : "展示全部申请，按创建时间倒序。"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  {user.role !== Role.STUDENT ? <TableHead>申请人</TableHead> : null}
                  <TableHead>化学品 / 批次</TableHead>
                  <TableHead>数量</TableHead>
                  <TableHead>用途</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>提交时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requisitions.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={user.role !== Role.STUDENT ? 8 : 7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无领用申请
                    </TableCell>
                  </TableRow>
                ) : (
                  requisitions.map((requisition) => {
                    const cancellable =
                      CANCELLABLE_STATUSES.includes(requisition.status) &&
                      (requisition.applicantId === user.id ||
                        user.role === Role.ADMIN);

                    return (
                      <TableRow key={requisition.id}>
                        <TableCell className="font-mono text-xs">
                          {requisition.requisitionNo}
                        </TableCell>
                        {user.role !== Role.STUDENT ? (
                          <TableCell>{requisition.applicant.name}</TableCell>
                        ) : null}
                        <TableCell>
                          <div className="font-medium">
                            {requisition.chemical.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {requisition.batch.batchNo}
                          </div>
                        </TableCell>
                        <TableCell>
                          {requisition.quantity.toFixed(3)} {requisition.unit}
                        </TableCell>
                        <TableCell className="max-w-56">
                          <p className="line-clamp-2 text-sm">
                            {requisition.purpose}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(requisition.status)}>
                            {REQUISITION_STATUS_LABELS[requisition.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(requisition.createdAt, "yyyy-MM-dd HH:mm")}
                        </TableCell>
                        <TableCell>
                          {cancellable ? (
                            <form action={cancelRequisitionAction}>
                              <input
                                type="hidden"
                                name="requisitionId"
                                value={requisition.id}
                              />
                              <Button
                                type="submit"
                                size="sm"
                                variant="outline"
                              >
                                取消申请
                              </Button>
                            </form>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              -
                            </span>
                          )}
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
