import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  ClipboardList,
  FilePenLine,
  History,
  PackageCheck,
  Recycle,
  Undo2,
} from "lucide-react";

import {
  cancelRequisitionAction,
  issueRequisitionAction,
  registerUsageAction,
} from "@/actions/requisitions";
import { ActionToast } from "@/components/shared/action-toast";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import {
  AlertLevelBadge,
  BatchStatusBadge,
  RequisitionStatusBadge,
  WasteStatusBadge,
} from "@/components/shared/status-badges";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  InventoryTxType,
  RequisitionStatus,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { getRequisitionDetailForViewer } from "@/lib/services/requisition-query.service";
import {
  APPROVAL_ACTION_LABELS,
  INVENTORY_TX_TYPE_LABELS,
  WASTE_STATUS_LABELS,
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
  if (message === "issued") {
    return { tone: "success", text: "已确认领用并扣减库存" };
  }
  if (message === "used") {
    return { tone: "success", text: "使用登记已完成" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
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

  const wasteById = new Map(
    requisition.wasteRecords.map((waste) => [waste.id, waste]),
  );
  const hasIssueTransaction = requisition.inventoryTransactions.some(
    (transaction) => transaction.type === InventoryTxType.REQUISITION_OUT,
  );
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
    ...requisition.inventoryTransactions.map((transaction) => {
      const quantity = Math.abs(Number(transaction.quantity)).toFixed(3);
      if (transaction.type === InventoryTxType.REQUISITION_OUT) {
        return {
          label: "确认领用出库",
          time: transaction.createdAt,
          description: `批次 ${requisition.batchNo} · 出库 ${quantity} ${requisition.unit} · 余额 ${transaction.balanceAfter} ${requisition.unit}`,
        };
      }
      if (transaction.type === InventoryTxType.RETURN) {
        return {
          label: "使用登记余量回库",
          time: transaction.createdAt,
          description: `回库 ${quantity} ${requisition.unit} · 余额 ${transaction.balanceAfter} ${requisition.unit}`,
        };
      }
      return {
        label: `库存流水 · ${INVENTORY_TX_TYPE_LABELS[transaction.type]}`,
        time: transaction.createdAt,
        description: `数量 ${transaction.quantity} ${requisition.unit} · 余额 ${transaction.balanceAfter} ${requisition.unit}`,
      };
    }),
    ...(requisition.issuedAt && !hasIssueTransaction
      ? [
          {
            label: "确认领用出库",
            time: requisition.issuedAt,
            description: "批次可用量已扣减并写入库存流水",
          },
        ]
      : []),
    ...(requisition.usage
      ? [
          {
            label: "使用登记",
            time: requisition.usage.usageDate,
            description: `实际使用 ${requisition.usage.usedQuantity} ${requisition.unit} · 回库 ${requisition.usage.returnedQuantity} ${requisition.unit}${requisition.usage.remark ? ` · 备注：${requisition.usage.remark}` : ""}`,
          },
        ]
      : []),
    ...requisition.wasteRecords.map((waste) => ({
      label: `关联废液登记 · ${waste.wasteNo}`,
      time: waste.createdAt,
      description: `${waste.chemicalName} · ${waste.quantity} ${waste.unit} · ${WASTE_STATUS_LABELS[waste.status]}`,
    })),
    ...requisition.auditLogs
      .filter((log) => {
        if (
          log.targetType === "Requisition" &&
          log.action === "撤回领用申请"
        ) {
          return true;
        }
        if (
          log.targetType === "WasteRecord" &&
          ["废液暂存", "废液移交", "废液处置"].includes(log.action)
        ) {
          return true;
        }
        if (
          log.targetType === "Batch" &&
          log.action === "过期批次报废处置"
        ) {
          return true;
        }
        return false;
      })
      .map((log) => {
        let description = `操作人：${log.userName}`;
        if (log.targetType === "WasteRecord") {
          const waste = wasteById.get(log.targetId ?? "");
          description = waste
            ? `废液 ${waste.wasteNo} · ${waste.category} · 操作人：${log.userName}`
            : `关联废液 · 操作人：${log.userName}`;
        } else if (log.targetType === "Batch") {
          description = `批次 ${requisition.batchNo} · 操作人：${log.userName}`;
        }
        return {
          label: log.action,
          time: log.createdAt,
          description,
        };
      }),
    ...(requisition.usedAt && !requisition.usage
      ? [
          {
            label: "使用登记完成",
            time: requisition.usedAt,
            description: "使用登记完成",
          },
        ]
      : []),
  ].sort((a, b) => a.time.getTime() - b.time.getTime());
  const today = format(new Date(), "yyyy-MM-dd");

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
            <RequisitionStatusBadge status={requisition.status} />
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
            查看全流程时间线
          </a>
          {requisition.canWithdraw ? (
            <form
              id="withdraw-requisition-form"
              action={cancelRequisitionAction}
            >
              <input
                type="hidden"
                name="requisitionId"
                value={requisition.id}
              />
              <ConfirmActionButton
                formId="withdraw-requisition-form"
                label="撤回申请"
                title="确认撤回申请？"
                description="撤回后申请状态变为已取消，审批流程将终止，且不可恢复。"
                confirmLabel="确认撤回"
                variant="outline"
                confirmVariant="destructive"
                icon={<Undo2 className="size-4" />}
              />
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

      {requisition.canIssue ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackageCheck className="size-4" />
              确认领用
            </CardTitle>
            <CardDescription>
              确认后会在事务中再次校验批次状态、有效期与库存，扣减可用量并写入
              REQUISITION_OUT 库存流水。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              id="issue-requisition-form"
              action={issueRequisitionAction}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <input
                type="hidden"
                name="requisitionId"
                value={requisition.id}
              />
              <input
                type="hidden"
                name="returnTo"
                value={`/requisitions/${requisition.id}`}
              />
              <p className="text-sm text-muted-foreground">
                当前批次可用库存 {requisition.batchAvailableQuantity}{" "}
                {requisition.unit}，本次领用 {requisition.quantity}{" "}
                {requisition.unit}。
              </p>
              <ConfirmActionButton
                formId="issue-requisition-form"
                label="确认领用"
                title="确认领用出库？"
                description={`确认后将扣减批次可用库存 ${requisition.quantity} ${requisition.unit}，并写入库存流水。`}
                confirmLabel="确认领用"
                variant="default"
                confirmVariant="default"
                icon={<PackageCheck className="size-4" />}
              />
            </form>
          </CardContent>
        </Card>
      ) : null}

      {requisition.canRegisterUsage ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FilePenLine className="size-4" />
              使用登记
            </CardTitle>
            <CardDescription>
              填写实际使用量，系统按“申请数量 - 实际使用量”自动计算回库量；实际用量为
              0 时按整单退回处理，必须填写原因。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              id="usage-requisition-form"
              action={registerUsageAction}
              className="space-y-4"
            >
              <input
                type="hidden"
                name="requisitionId"
                value={requisition.id}
              />
              <input
                type="hidden"
                name="returnTo"
                value={`/requisitions/${requisition.id}`}
              />
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="usage-quantity">
                    实际使用量（{requisition.unit}）
                  </Label>
                  <Input
                    id="usage-quantity"
                    name="usedQuantity"
                    type="number"
                    min="0"
                    max={requisition.quantity}
                    step="0.001"
                    defaultValue={requisition.quantity}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="usage-date">使用日期</Label>
                  <Input
                    id="usage-date"
                    name="usageDate"
                    type="date"
                    defaultValue={today}
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2 xl:col-span-1">
                  <Label htmlFor="usage-remark">
                    备注 / 整单退回原因
                  </Label>
                  <Textarea
                    id="usage-remark"
                    name="remark"
                    rows={1}
                    placeholder="实际用量为 0 时必填"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  回库量为申请数量与实际使用量之差；若批次原为 EXHAUSTED，回库后将按有效期恢复
                  IN_STOCK 或置为 EXPIRED_LOCKED。
                </p>
                <ConfirmActionButton
                  formId="usage-requisition-form"
                  label="提交使用登记"
                  title="确认提交使用登记？"
                  description="提交后将更新申请状态，并按申请数量与实际用量处理余量回库，请先核对实际用量与备注。"
                  confirmLabel="确认提交"
                  variant="default"
                  confirmVariant="default"
                />
              </div>
            </form>
          </CardContent>
        </Card>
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
                <BatchStatusBadge status={requisition.batchStatus} />
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">批次预警级别</div>
              <div className="mt-1">
                <AlertLevelBadge level={requisition.batchWarningLevel} />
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
            {requisition.usage ? (
              <>
                <div>
                  <div className="text-xs text-muted-foreground">
                    实际使用量
                  </div>
                  <div className="mt-1">
                    {requisition.usage.usedQuantity} {requisition.unit}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">回库数量</div>
                  <div className="mt-1">
                    {requisition.usage.returnedQuantity}{" "}
                    {requisition.unit}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">使用日期</div>
                  <div className="mt-1">
                    {format(requisition.usage.usageDate, "yyyy-MM-dd")}
                  </div>
                </div>
                {requisition.usage.remark ? (
                  <div>
                    <div className="text-xs text-muted-foreground">
                      备注 / 退回原因
                    </div>
                    <div className="mt-1">{requisition.usage.remark}</div>
                  </div>
                ) : null}
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Recycle className="size-4" />
            关联废液记录
          </CardTitle>
          <CardDescription>
            共 {requisition.wasteRecords.length} 条关联废液记录，形成“领用—使用—废液—处置”追溯。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requisition.wasteRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              暂无关联废液记录。
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {requisition.wasteRecords.map((waste) => (
                <Link
                  key={waste.id}
                  href={`/waste/${waste.id}`}
                  className="rounded-lg border p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {waste.wasteNo}
                    </span>
                    <WasteStatusBadge status={waste.status} />
                    <Badge variant="secondary">{waste.category}</Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium">
                    {waste.chemicalName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {waste.quantity} {waste.unit} · 登记于{" "}
                    {format(waste.createdAt, "yyyy-MM-dd HH:mm")}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card id="timeline">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" />
            全流程时间线
          </CardTitle>
          <CardDescription>
            合并提交、审批、领用出库、使用登记、余量回库、废液与处置记录及审计事件。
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
