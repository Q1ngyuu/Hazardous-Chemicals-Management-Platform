import type { Metadata } from "next";
import { format } from "date-fns";
import { ListChecks, PackageCheck } from "lucide-react";

import {
  issueRequisitionAction,
  processApprovalAction,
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
import {
  ApprovalAction,
  RequisitionStatus,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canApproveStep,
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { REQUISITION_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "审批待办 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "approved") {
    return { tone: "success", text: "审批已通过" };
  }
  if (message === "rejected") {
    return { tone: "success", text: "审批已驳回" };
  }
  if (message === "issued") {
    return { tone: "success", text: "已确认领用出库" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.APPROVAL_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canIssue = await hasPermission(user, PERMISSIONS.APPROVAL_SAFETY);

  const [pending, approved, rules] = await Promise.all([
    prisma.requisition.findMany({
      where: {
        status: {
          in: [
            RequisitionStatus.PENDING_TEACHER,
            RequisitionStatus.PENDING_SAFETY,
          ],
        },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        requisitionNo: true,
        currentStep: true,
        status: true,
        quantity: true,
        unit: true,
        purpose: true,
        createdAt: true,
        applicant: { select: { name: true } },
        chemical: { select: { name: true, hazardLevel: true } },
        batch: { select: { batchNo: true } },
      },
    }),
    prisma.requisition.findMany({
      where: { status: RequisitionStatus.APPROVED },
      orderBy: { updatedAt: "asc" },
      select: {
        id: true,
        requisitionNo: true,
        quantity: true,
        unit: true,
        purpose: true,
        applicant: { select: { name: true } },
        chemical: { select: { name: true } },
        batch: { select: { batchNo: true } },
      },
    }),
    prisma.approvalRule.findMany({
      select: { hazardLevel: true, approverRoles: true, enabled: true },
    }),
  ]);

  const ruleMap = new Map(rules.map((rule) => [rule.hazardLevel, rule]));
  const pendingWithAccess = await Promise.all(
    pending.map(async (requisition) => {
      const rule = ruleMap.get(requisition.chemical.hazardLevel);
      const canApprove = rule
        ? await canApproveStep(rule, requisition.currentStep, user)
        : false;
      return { ...requisition, canApprove };
    }),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">审批待办</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          按当前审批链处理待审批申请；安全员或管理员可对已通过的申请确认领用出库。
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
            <ListChecks className="size-4" />
            待审批申请
          </CardTitle>
          <CardDescription>
            只有当前步骤对应的审批角色且拥有对应审批权限时才会显示审批按钮。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pendingWithAccess.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无待审批申请。</p>
          ) : (
            pendingWithAccess.map((requisition) => (
              <div
                key={requisition.id}
                className="rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {requisition.requisitionNo}
                      </span>
                      <Badge variant="secondary">
                        {REQUISITION_STATUS_LABELS[requisition.status]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        第 {requisition.currentStep} 步
                      </span>
                    </div>
                    <p className="font-medium">
                      {requisition.chemical.name} · {requisition.batch.batchNo}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      申请人：{requisition.applicant.name} · 数量{" "}
                      {requisition.quantity.toFixed(3)} {requisition.unit} ·
                      用途：{requisition.purpose}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      提交时间：{format(requisition.createdAt, "yyyy-MM-dd HH:mm")}
                    </p>
                  </div>
                </div>

                {requisition.canApprove ? (
                  <form
                    action={processApprovalAction}
                    className="mt-4 flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="hidden"
                      name="requisitionId"
                      value={requisition.id}
                    />
                    <Input
                      name="comment"
                      placeholder="审批意见（驳回时可填写原因）"
                      className="h-8 w-full sm:w-72"
                    />
                    <Button
                      type="submit"
                      name="action"
                      value={ApprovalAction.APPROVE}
                      size="sm"
                    >
                      通过
                    </Button>
                    <Button
                      type="submit"
                      name="action"
                      value={ApprovalAction.REJECT}
                      size="sm"
                      variant="destructive"
                    >
                      驳回
                    </Button>
                  </form>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">
                    当前账号不是该步骤的审批人，等待对应角色处理。
                  </p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {canIssue ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck className="size-4" />
              已通过待领用
            </CardTitle>
            <CardDescription>
              确认领用后会在事务中扣减批次可用量并写入库存流水。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {approved.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                暂无已通过待领用的申请。
              </p>
            ) : (
              approved.map((requisition) => (
                <div
                  key={requisition.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="text-sm">
                    <p className="font-medium">
                      {requisition.chemical.name} · {requisition.batch.batchNo}
                    </p>
                    <p className="text-muted-foreground">
                      {requisition.requisitionNo} ·{" "}
                      {requisition.applicant.name} ·{" "}
                      {requisition.quantity.toFixed(3)} {requisition.unit} ·{" "}
                      {requisition.purpose}
                    </p>
                  </div>
                  <form action={issueRequisitionAction}>
                    <input
                      type="hidden"
                      name="requisitionId"
                      value={requisition.id}
                    />
                    <Button type="submit" size="sm">
                      确认领用
                    </Button>
                  </form>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
