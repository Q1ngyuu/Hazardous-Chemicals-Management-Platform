import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import {
  RefreshCw,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";

import {
  handleAlertAction,
  syncWarningsAction,
} from "@/actions/alerts";
import { createBatchScrapWasteAction } from "@/actions/waste";
import { ActionToast } from "@/components/shared/action-toast";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import {
  AlertLevelBadge,
  AlertStatusBadge,
  BatchStatusBadge,
} from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertStatus,
  Role,
  WarningLevel,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { canTransition } from "@/lib/domain/state-machine";
import { getRemainingDays } from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  getLatestWarningScan,
} from "@/lib/services/warning.service";
import { getWarningSyncFlash } from "@/lib/warning-sync-flash";
import {
  ALERT_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "过期预警 | 实验室危险化学品管理平台",
};

const LEVELS = [
  WarningLevel.L1,
  WarningLevel.L2,
  WarningLevel.L3,
];

function getFlash(params: {
  message?: string;
  error?: string;
  scanned?: string;
  created?: string;
  updated?: string;
  locked?: string;
}): { tone: "success" | "error"; text: string } | null {
  if (params.message === "handled") {
    return { tone: "success", text: "预警处理已保存" };
  }
  return getWarningSyncFlash(params);
}

export default async function WarningsPage({
  searchParams,
}: {
  searchParams: Promise<{
    level?: string;
    status?: string;
    message?: string;
    error?: string;
    scanned?: string;
    created?: string;
    updated?: string;
    locked?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.WARNING_READ);
  const params = await searchParams;
  const flash = getFlash(params);
  const canManage = await hasPermission(user, PERMISSIONS.WARNING_MANAGE);
  const latestScan = await getLatestWarningScan();

  const selectedLevel = LEVELS.includes(params.level as WarningLevel)
    ? (params.level as WarningLevel)
    : null;
  const selectedStatus =
    params.status &&
    Object.values(AlertStatus).includes(params.status as AlertStatus)
      ? (params.status as AlertStatus)
      : null;

  const alerts = await prisma.alert.findMany({
    where: {
      ...(selectedLevel ? { level: selectedLevel } : {}),
      ...(selectedStatus ? { status: selectedStatus } : {}),
    },
    orderBy: [{ detectedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      level: true,
      status: true,
      message: true,
      detectedAt: true,
      handledAt: true,
      note: true,
      batch: {
        select: {
          id: true,
          batchNo: true,
          storageLocation: true,
          availableQuantity: true,
          unit: true,
          expiryDate: true,
          status: true,
          chemical: { select: { name: true } },
          wasteRecords: {
            orderBy: { createdAt: "desc" },
            select: { id: true, wasteNo: true, status: true },
          },
        },
      },
      handler: { select: { name: true } },
    },
  });

  const groups = (selectedLevel ? [selectedLevel] : LEVELS).map((level) => ({
    level,
    alerts: alerts.filter((alert) => alert.level === level),
  }));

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
          <h1 className="text-2xl font-semibold tracking-tight">过期预警</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            按上海自然日计算剩余天数：L1 为临界期提示，L2 为临近过期预警，L3 为过期锁定。预警级别仅由数据计算得出。
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            最近扫描：
            {latestScan
              ? `${format(latestScan.at, "yyyy-MM-dd HH:mm")}（${latestScan.userName}）· 扫描 ${latestScan.result.scanned} 个批次，新增 ${latestScan.result.created} 条，更新 ${latestScan.result.updated} 条，锁定 ${latestScan.result.locked} 个批次`
              : "暂无扫描记录"}
          </p>
        </div>
        {canManage ? (
          <form action={syncWarningsAction}>
            <input type="hidden" name="returnTo" value="warnings" />
            <FormSubmitButton pendingText="同步中...">
              <RefreshCw className="size-4" />
              立即同步预警
            </FormSubmitButton>
          </form>
        ) : null}
      </div>

      {user.role === Role.STUDENT ? (
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-700 dark:text-blue-400">
          当前账号为学生只读角色，仅可查看预警信息，不能确认或解决预警。
        </div>
      ) : null}

      {!canManage ? (
        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          当前账号仅可查看预警信息；确认与解决预警需要安全员或管理员权限。
        </div>
      ) : null}

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
        <strong>L3 过期锁定</strong>：L3 预警不能在预警页直接标记解决，需通过后续“过期批次处置”流程关闭；确认后仍保持锁定状态。
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TriangleAlert className="size-4" />
            预警筛选
          </CardTitle>
          <CardDescription>
            按等级与处理状态筛选；同步操作会补充缺失的当前级别预警、更新提示文案，不会重置已处理记录。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label
                htmlFor="warning-level"
                className="text-xs text-muted-foreground"
              >
                预警等级
              </label>
              <select
                id="warning-level"
                name="level"
                defaultValue={selectedLevel ?? ""}
                className="h-8 w-40 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部等级</option>
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {WARNING_LEVEL_LABELS[level]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="warning-status"
                className="text-xs text-muted-foreground"
              >
                处理状态
              </label>
              <select
                id="warning-status"
                name="status"
                defaultValue={selectedStatus ?? ""}
                className="h-8 w-40 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部状态</option>
                {Object.values(AlertStatus).map((status) => (
                  <option key={status} value={status}>
                    {ALERT_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <FormSubmitButton size="sm" pendingText="筛选中...">
              筛选
            </FormSubmitButton>
            <a
              href="/warnings"
              className="inline-flex h-8 items-center rounded-lg border border-input px-3 text-sm hover:bg-muted"
            >
              重置
            </a>
          </form>
        </CardContent>
      </Card>

      {groups.map((group) => (
        <Card key={group.level}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="size-4" />
              <AlertLevelBadge level={group.level} />
              <Badge variant="outline">{group.alerts.length} 条</Badge>
            </CardTitle>
            <CardDescription>
              {group.level === WarningLevel.L1
                ? "临界期阈值 < 剩余天数 ≤ 临期阈值"
                : group.level === WarningLevel.L2
                  ? "0 ≤ 剩余天数 ≤ 临界期阈值"
                  : "剩余天数小于 0，批次已锁定，禁止领用与出库"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {group.alerts.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                暂无 {WARNING_LEVEL_LABELS[group.level]} 级别的预警。
              </p>
            ) : (
              group.alerts.map((alert) => {
                const remainingDays = getRemainingDays(
                  { expiryDate: alert.batch.expiryDate },
                  new Date(),
                );
                const isL3 = alert.level === WarningLevel.L3;
                const canAcknowledge =
                  canManage &&
                  canTransition(
                    "alert",
                    alert.status,
                    AlertStatus.ACKNOWLEDGED,
                  );
                const canResolve =
                  canManage &&
                  !isL3 &&
                  canTransition(
                    "alert",
                    alert.status,
                    AlertStatus.RESOLVED,
                  );
                const activeWaste = alert.batch.wasteRecords.find(
                  (waste) => waste.status !== "DISPOSED",
                );

                return (
                  <div
                    key={alert.id}
                    className="rounded-lg border p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {alert.batch.chemical.name}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {alert.batch.batchNo}
                          </span>
                          <AlertLevelBadge level={alert.level} />
                          <AlertStatusBadge status={alert.status} />
                        </div>
                        <p className="text-sm">{alert.message}</p>
                        <dl className="grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-4">
                          <div>
                            <dt className="inline">库位：</dt>
                            <dd className="inline">
                              {alert.batch.storageLocation ?? "-"}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline">数量：</dt>
                            <dd className="inline">
                              {alert.batch.availableQuantity.toFixed(3)}{" "}
                              {alert.batch.unit}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline">有效期：</dt>
                            <dd className="inline">
                              {format(alert.batch.expiryDate, "yyyy-MM-dd")}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline">剩余天数：</dt>
                            <dd
                              className={cn(
                                "inline",
                                remainingDays < 0 && "text-destructive",
                              )}
                            >
                              {remainingDays < 0
                                ? `已过期 ${Math.abs(remainingDays)} 天`
                                : `${remainingDays} 天`}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline">批次状态：</dt>
                            <dd className="inline">
                              <BatchStatusBadge status={alert.batch.status} />
                            </dd>
                          </div>
                          <div>
                            <dt className="inline">检测时间：</dt>
                            <dd className="inline">
                              {format(alert.detectedAt, "yyyy-MM-dd HH:mm")}
                            </dd>
                          </div>
                        </dl>
                        {alert.handler ? (
                          <p className="text-xs text-muted-foreground">
                            处理人：{alert.handler.name}
                            {alert.handledAt
                              ? ` · ${format(alert.handledAt, "yyyy-MM-dd HH:mm")}`
                              : ""}
                            {alert.note ? ` · 备注：${alert.note}` : ""}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {canAcknowledge || canResolve ? (
                      <form
                        id={`alert-handle-${alert.id}`}
                        action={handleAlertAction}
                        className="mt-4 flex flex-wrap items-start gap-2"
                      >
                        <input type="hidden" name="alertId" value={alert.id} />
                        <Textarea
                          name="note"
                          rows={1}
                          placeholder={
                            canAcknowledge && !canResolve
                              ? "确认备注（必填）"
                              : canAcknowledge
                                ? "确认备注或处理说明（必填）"
                                : "处理说明（必填）"
                          }
                          required
                          className="min-h-8 w-full sm:w-80"
                        />
                        {canAcknowledge ? (
                          <ConfirmActionButton
                            formId={`alert-handle-${alert.id}`}
                            name="action"
                            value="ACK"
                            label="确认"
                            title="确认该预警？"
                            description="确认后预警进入已确认状态，仍需后续处理；L3 预警不会因此解除批次锁定。"
                            confirmLabel="确认预警"
                            variant="outline"
                            confirmVariant="default"
                          />
                        ) : null}
                        {canResolve ? (
                          <ConfirmActionButton
                            formId={`alert-handle-${alert.id}`}
                            name="action"
                            value="RESOLVE"
                            label="标记已解决"
                            title="确认标记该预警为已解决？"
                            description="请确认预警对应的风险已消除，处理说明将写入审计日志。"
                            confirmLabel="确认解决"
                            variant="destructive"
                            confirmVariant="destructive"
                          />
                        ) : null}
                      </form>
                    ) : null}

                    {isL3 && canManage ? (
                      <div className="mt-4 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-3 text-sm">
                        {alert.batch.status === "DISPOSED" ? (
                          <span className="text-muted-foreground">
                            该过期批次已完成报废处置。
                          </span>
                        ) : activeWaste ? (
                          <Link
                            href={`/waste/${activeWaste.id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            继续处置废液记录 {activeWaste.wasteNo}
                          </Link>
                        ) : (
                          <form
                            id={`scrap-batch-${alert.batch.id}`}
                            action={createBatchScrapWasteAction}
                            className="flex flex-wrap items-center justify-between gap-3"
                          >
                            <input
                              type="hidden"
                              name="batchId"
                              value={alert.batch.id}
                            />
                            <span className="text-muted-foreground">
                              创建一条“废弃试剂”报废记录，完成处置后将自动报废该批次并关闭预警。
                            </span>
                            <ConfirmActionButton
                              formId={`scrap-batch-${alert.batch.id}`}
                              label="报废处置"
                              title="确认创建过期批次报废记录？"
                              description="将创建一条“废弃试剂”报废记录；完成暂存、移交与处置后，系统自动报废该批次并关闭预警。"
                              confirmLabel="确认创建"
                              variant="destructive"
                              confirmVariant="destructive"
                            />
                          </form>
                        )}
                      </div>
                    ) : null}

                    {isL3 && alert.status !== AlertStatus.RESOLVED ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        L3 过期锁定预警不能直接解决，需通过“报废处置”创建或继续处置记录，处置完成后自动关闭。
                      </p>
                    ) : null}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
