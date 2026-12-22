import type { Metadata } from "next";
import { format } from "date-fns";
import { TriangleAlert } from "lucide-react";

import { handleAlertAction } from "@/actions/alerts";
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
import { AlertStatus, WarningLevel } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { ALERT_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "过期预警 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "handled") {
    return { tone: "success", text: "预警处理已保存" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function levelVariant(level: WarningLevel) {
  if (level === WarningLevel.L3) {
    return "destructive" as const;
  }
  if (level === WarningLevel.L2) {
    return "secondary" as const;
  }
  return "outline" as const;
}

function statusVariant(status: AlertStatus) {
  if (status === AlertStatus.RESOLVED) {
    return "outline" as const;
  }
  if (status === AlertStatus.ACKNOWLEDGED) {
    return "secondary" as const;
  }
  return "destructive" as const;
}

export default async function WarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.WARNING_READ);
  const params = await searchParams;
  const flash = getFlash(params.message, params.error);
  const canManage = await hasPermission(user, PERMISSIONS.WARNING_MANAGE);

  const alerts = await prisma.alert.findMany({
    orderBy: [{ status: "asc" }, { detectedAt: "desc" }],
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
          batchNo: true,
          expiryDate: true,
          chemical: { select: { name: true } },
        },
      },
      handler: { select: { name: true } },
    },
  });

  const openCount = alerts.filter(
    (alert) => alert.status !== AlertStatus.RESOLVED,
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">过期预警</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          批次级三级保质期预警：L1 为 8–30 天，L2 为 0–7 天，L3 为已过期。安全员或管理员可确认并处理预警。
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
            <TriangleAlert className="size-4" />
            预警列表
          </CardTitle>
          <CardDescription>
            共 {alerts.length} 条预警，其中未解决 {openCount} 条。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无预警。</p>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={levelVariant(alert.level)}>
                        {alert.level}
                      </Badge>
                      <Badge variant={statusVariant(alert.status)}>
                        {ALERT_STATUS_LABELS[alert.status]}
                      </Badge>
                      <span className="text-sm font-medium">
                        {alert.batch.chemical.name} · {alert.batch.batchNo}
                      </span>
                    </div>
                    <p className="text-sm">{alert.message}</p>
                    <p className="text-xs text-muted-foreground">
                      检测时间：{format(alert.detectedAt, "yyyy-MM-dd HH:mm")} ·
                      有效期至：{format(alert.batch.expiryDate, "yyyy-MM-dd")}
                      {alert.handler
                        ? ` · 处理人：${alert.handler.name}`
                        : ""}
                    </p>
                    {alert.note ? (
                      <p className="text-xs text-muted-foreground">
                        处理备注：{alert.note}
                      </p>
                    ) : null}
                  </div>
                </div>

                {canManage && alert.status !== AlertStatus.RESOLVED ? (
                  <form
                    action={handleAlertAction}
                    className="mt-4 flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="alertId" value={alert.id} />
                    <Input
                      name="note"
                      placeholder="处理备注（可选）"
                      className="h-8 w-full sm:w-64"
                    />
                    {alert.status === AlertStatus.OPEN ? (
                      <Button
                        type="submit"
                        name="action"
                        value="ACK"
                        size="sm"
                        variant="outline"
                      >
                        确认预警
                      </Button>
                    ) : null}
                    <Button
                      type="submit"
                      name="action"
                      value="RESOLVE"
                      size="sm"
                    >
                      标记解决
                    </Button>
                  </form>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
