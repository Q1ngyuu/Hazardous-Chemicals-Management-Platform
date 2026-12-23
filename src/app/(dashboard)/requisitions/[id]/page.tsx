import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  ClipboardList,
  History,
  Undo2,
} from "lucide-react";

import { cancelRequisitionAction } from "@/actions/requisitions";
import { ActionToast } from "@/components/shared/action-toast";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  RequisitionStatus,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { getRequisitionDetailForViewer } from "@/lib/services/requisition-query.service";
import {
  APPROVAL_ACTION_LABELS,
  BATCH_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "领用申请详情 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "领用申请已提交" };
  }
  if (message === "cancelled") {
    return { tone: "success", text: "领用申请已撤回" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function statusVariant(status: RequisitionStatus) {
  if (status === RequisitionStatus.REJECTED) return "destructive" as const;
  if (
    status === RequisitionStatus.APPROVED ||
    status === RequisitionStatus.ISSUED ||
    status === RequisitionStatus.USED
  ) {
    return "default" as const;
  }
  return "outline" as const;
}

export default async function RequisitionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.REQUISITION_READ);
  const { id } = await params;
  const query = await searchParams;
  const flash = getFlash(query.message, query.error);

  const result = await getRequisitionDetailForViewer(id, user);
  if (!result) {
    notFound();
  }
  if (!result.canView) {
    forbidden();
  }
  const requisition = result;

  const timeline = [
    {
      label: "提交领用申请",
      time: requisition.createdAt,
      description: `申请人：${requisition.applicantName}`,
    },
    ...requisition.approvals.map((approval) => ({
      label: `第 ${approval.step} 步 · ${ROLE_LABELS[approval.approverRole]}审批${APPROVAL_ACTION_LABELS[approval.action]}`,
      time: approval.createdAt,
      description: [
        `审批人：${approval.approverName}`,
        approval.comment ? `意见：${approval.comment}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    })),
    ...(requisition.issuedAt
      ? [
          {
            label: "确认领用出库",
            time: requisition.issuedAt,
            description: "批次可用量已扣减并写入库存流水",
          },
        ]
      : []),
    ...(requisition.usedAt
      ? [
          {
            label: "使用登记完成",
            time: requisition.usedAt,
            description: requisition.usage
              ? `使用 ${requisition.usage.usedQuantity} ${requisition.unit}，回库 ${requisition.usage.returnedQuantity} ${requisition.unit}`
              : "使用登记完成",
          },
        ]
      : []),
    ...(requisition.status === RequisitionStatus.CANCELLED
      ? [
          {
            label: "申请人撤回",
            time: requisition.updatedAt,
            description: "待审批申请已撤回，状态置为已取消",
          },
        ]
      : []),
  ].sort((a, b) => a.time.getTime() - b.time.getTime());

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
            href="/requisitions"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回领用申请
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-semibold tracking-tight">
              {requisition.requisitionNo}
            </h1>
            <Badge variant={statusVariant(requisition.status)}>
              {REQUISITION_STATUS_LABELS[requisition.status]}
            </Badge>
            <Badge variant="outline">
              审批进度 {requisition.progress}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            提交时间：
            {format(requisition.createdAt, "yyyy-MM-dd HH:mm")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="#timeline"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <History className="size-4" />
            查看状态时间线
          </a>
          {requisition.canWithdraw ? (
            <form action={cancelRequisitionAction}>
              <input
                type="hidden"
                name="requisitionId"
                value={requisition.id}
              />
              <Button type="submit" variant="outline">
                <Undo2 className="size-4" />
                撤回申请
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      {requisition.status === RequisitionStatus.REJECTED ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <strong>驳回原因：</strong>
          {requisition.rejectReason ?? "审批驳回"}
        </div>
      ) : null}

      {requisition.canWithdraw ? (
        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          当前申请仍在待审批状态，申请人可撤回；撤回后状态将变为已取消。
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="size-4" />
              申请信息
            </CardTitle>
            <CardDescription>
              领用数量、用途、项目与审批进度。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">申请人</dt>
                <dd className="mt-1 text-sm">
                  {requisition.applicantName}（
                  {requisition.applicantUsername}）
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">化学品</dt>
                <dd className="mt-1 text-sm">
                  {requisition.chemicalName}（{requisition.chemicalCode}）
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">批次</dt>
                <dd className="mt-1 text-sm">
                  {requisition.batchNo} · 有效期{" "}
                  {format(requisition.batchExpiryDate, "yyyy-MM-dd")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">申请数量</dt>
                <dd className="mt-1 text-sm">
                  {requisition.quantity} {requisition.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">用途</dt>
                <dd className="mt-1 text-sm">{requisition.purpose}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">项目 / 课题组</dt>
                <dd className="mt-1 text-sm">
                  {requisition.projectName ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">预计归还日期</dt>
                <dd className="mt-1 text-sm">
                  {requisition.expectedReturnDate
                    ? format(requisition.expectedReturnDate, "yyyy-MM-dd")
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">审批进度</dt>
                <dd className="mt-1 text-sm">{requisition.progress}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">当前待谁审批</dt>
                <dd className="mt-1 text-sm">
                  {requisition.currentApproverRole
                    ? ROLE_LABELS[requisition.currentApproverRole]
                    : "-"}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>批次与执行信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">批次状态</div>
              <div className="mt-1">
                {BATCH_STATUS_LABELS[requisition.batchStatus]}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">批次预警级别</div>
              <div className="mt-1">
                {WARNING_LEVEL_LABELS[requisition.batchWarningLevel]}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">当前可用库存</div>
              <div className="mt-1">
                {requisition.batchAvailableQuantity} {requisition.unit}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">库位</div>
              <div className="mt-1">{requisition.batchLocation ?? "-"}</div>
            </div>
            {requisition.issuedAt ? (
              <div>
                <div className="text-xs text-muted-foreground">确认领用时间</div>
                <div className="mt-1">
                  {format(requisition.issuedAt, "yyyy-MM-dd HH:mm")}
                </div>
              </div>
            ) : null}
            {requisition.usedAt ? (
              <div>
                <div className="text-xs text-muted-foreground">使用登记时间</div>
                <div className="mt-1">
                  {format(requisition.usedAt, "yyyy-MM-dd HH:mm")}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card id="timeline">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" />
            状态时间线
          </CardTitle>
          <CardDescription>
            从提交、审批到领用与使用登记的关键状态节点。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-5 border-l border-border pl-6">
            {timeline.map((item, index) => (
              <li key={`${item.label}-${item.time.getTime()}-${index}`} className="relative">
                <span className="absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-background bg-primary" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(item.time, "yyyy-MM-dd HH:mm")}
                  </span>
                </div>
                {item.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
