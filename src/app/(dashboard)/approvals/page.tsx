import type { Metadata } from "next";
import { format } from "date-fns";
import { ListChecks, PackageCheck } from "lucide-react";

import { issueRequisitionAction } from "@/actions/requisitions";
import { ApprovalActions } from "@/components/approvals/approval-actions";
import { ActionToast } from "@/components/shared/action-toast";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { RequisitionStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RequisitionStatus, Role } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { listApprovalTodos } from "@/lib/services/requisition-query.service";
import { ROLE_LABELS } from "@/lib/role-labels";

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

  const [todos, approved] = await Promise.all([
    listApprovalTodos(user),
    canIssue
      ? prisma.requisition.findMany({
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
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      {flash ? (
        <ActionToast
          key={`${flash.tone}-${flash.text}`}
          tone={flash.tone}
          message={flash.text}
        />
      ) : null}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">审批待办</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          仅展示当前角色可审批且状态与审批链当前步骤匹配的待办，按提交时间从早到晚排列。
        </p>
      </div>

      {user.role === Role.ADMIN ? (
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-700 dark:text-blue-400">
          管理员默认只读，不能替代教师/安全员审批；仅当审批链显式配置了管理员步骤时，才会出现管理员待办。
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="size-4" />
            待我审批
            <Badge variant="outline">{todos.length} 条</Badge>
          </CardTitle>
          <CardDescription>
            审批人不能审批自己提交的申请；同一申请不能被重复审批。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {todos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              当前没有您可审批的待办。
            </p>
          ) : (
            todos.map((requisition) => (
              <div
                key={requisition.id}
                className="rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {requisition.requisitionNo}
                      </span>
                      <RequisitionStatusBadge status={requisition.status} />
                      <Badge variant="outline">
                        第 {requisition.currentStep} / {requisition.totalSteps} 步
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        当前待{" "}
                        {ROLE_LABELS[requisition.currentApproverRole]}审批
                      </span>
                    </div>
                    <p className="font-medium">
                      {requisition.chemicalName} · {requisition.batchNo}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      申请人：{requisition.applicantName} · 数量{" "}
                      {requisition.quantity} {requisition.unit} · 用途：
                      {requisition.purpose}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      提交时间：
                      {format(requisition.createdAt, "yyyy-MM-dd HH:mm")}
                    </p>
                  </div>
                </div>

                <ApprovalActions requisitionId={requisition.id} />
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
                  <form
                    id={`issue-approval-${requisition.id}`}
                    action={issueRequisitionAction}
                  >
                    <input
                      type="hidden"
                      name="requisitionId"
                      value={requisition.id}
                    />
                    <input type="hidden" name="returnTo" value="/approvals" />
                    <ConfirmActionButton
                      formId={`issue-approval-${requisition.id}`}
                      label="确认领用"
                      title="确认领用出库？"
                      description={`确认后将扣减 ${requisition.chemical.name} 批次 ${requisition.batch.batchNo} 的可用库存 ${requisition.quantity.toFixed(3)} ${requisition.unit}，并写入库存流水。`}
                      confirmLabel="确认领用"
                      variant="default"
                      confirmVariant="default"
                    />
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
