import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, History, Recycle } from "lucide-react";

import { advanceWasteAction } from "@/actions/waste";
import { ActionToast } from "@/components/shared/action-toast";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { WasteStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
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
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canViewWasteRecord,
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  BATCH_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
} from "@/lib/status-labels";

export const metadata: Metadata = {
  title: "废液详情 | 实验室危险化学品管理平台",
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
  if (message === "scrap-created") {
    return { tone: "success", text: "已创建过期批次报废记录" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

export default async function WasteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.WASTE_READ);
  const { id } = await params;
  const query = await searchParams;

  const waste = await prisma.wasteRecord.findUnique({
    where: { id },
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
      receiver: true,
      disposalMethod: true,
      disposedAt: true,
      remark: true,
      createdById: true,
      createdAt: true,
      updatedAt: true,
      creator: { select: { name: true } },
      handler: { select: { name: true } },
      batch: {
        select: {
          id: true,
          batchNo: true,
          status: true,
          availableQuantity: true,
          unit: true,
          chemical: { select: { name: true } },
        },
      },
      requisition: {
        select: {
          id: true,
          requisitionNo: true,
          applicantId: true,
          status: true,
          applicant: { select: { name: true } },
        },
      },
    },
  });
  if (!waste) {
    notFound();
  }

  const canView = canViewWasteRecord(user, {
    createdById: waste.createdById,
    requisitionApplicantId: waste.requisition?.applicantId ?? null,
  });
  if (!canView) {
    forbidden();
  }

  const canManage = await hasPermission(user, PERMISSIONS.WASTE_MANAGE);
  const flash = getFlash(query.message, query.error);
  const today = format(new Date(), "yyyy-MM-dd");

  const timeline = [
    {
      label: "废液登记",
      time: waste.createdAt,
      description: `创建者：${waste.creator?.name ?? "-"}`,
    },
    ...(waste.handoverDate
      ? [
          {
            label: "移交处置单位",
            time: waste.handoverDate,
            description: `处置单位：${waste.disposalCompany ?? "-"} · 接收人：${waste.receiver ?? "-"}`,
          },
        ]
      : []),
    ...(waste.disposedAt
      ? [
          {
            label: "处置完成",
            time: waste.disposedAt,
            description: `处置方式：${waste.disposalMethod ?? "-"}`,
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
            href="/waste"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回废液回收
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-semibold tracking-tight">
              {waste.wasteNo}
            </h1>
            <WasteStatusBadge status={waste.status} />
            <Badge variant="secondary">{waste.category}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            产生日期：{format(waste.generationDate, "yyyy-MM-dd")}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Recycle className="size-4" />
              废液信息
            </CardTitle>
            <CardDescription>
              化学品、数量、容器、暂存位置与关联来源。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">化学品名称</dt>
                <dd className="mt-1 text-sm">{waste.chemicalName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">数量</dt>
                <dd className="mt-1 text-sm">
                  {waste.quantity.toFixed(3)} {waste.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">容器</dt>
                <dd className="mt-1 text-sm">{waste.container ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">暂存位置</dt>
                <dd className="mt-1 text-sm">
                  {waste.storageLocation ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">创建者</dt>
                <dd className="mt-1 text-sm">
                  {waste.creator?.name ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">当前经办人</dt>
                <dd className="mt-1 text-sm">
                  {waste.handler?.name ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">关联批次</dt>
                <dd className="mt-1 text-sm">
                  {waste.batch ? (
                    <Link
                      href={`/batches/${waste.batch.id}`}
                      className="hover:underline"
                    >
                      {waste.batch.chemical.name} /{" "}
                      {waste.batch.batchNo}（
                      {BATCH_STATUS_LABELS[waste.batch.status]}）
                    </Link>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">关联申请</dt>
                <dd className="mt-1 text-sm">
                  {waste.requisition ? (
                    <Link
                      href={`/requisitions/${waste.requisition.id}`}
                      className="hover:underline"
                    >
                      {waste.requisition.requisitionNo} ·{" "}
                      {waste.requisition.applicant.name} ·{" "}
                      {
                        REQUISITION_STATUS_LABELS[
                          waste.requisition.status as RequisitionStatus
                        ]
                      }
                    </Link>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">备注</dt>
                <dd className="mt-1 text-sm">{waste.remark ?? "-"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>移交与处置信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">移交日期</div>
              <div className="mt-1">
                {waste.handoverDate
                  ? format(waste.handoverDate, "yyyy-MM-dd")
                  : "-"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">处置单位</div>
              <div className="mt-1">{waste.disposalCompany ?? "-"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">接收人</div>
              <div className="mt-1">{waste.receiver ?? "-"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">处置方式</div>
              <div className="mt-1">{waste.disposalMethod ?? "-"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">处置日期</div>
              <div className="mt-1">
                {waste.disposedAt
                  ? format(waste.disposedAt, "yyyy-MM-dd")
                  : "-"}
              </div>
            </div>
            {waste.batch && waste.batch.status === "DISPOSED" ? (
              <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                关联过期批次已报废：可用量已置 0，并写入 SCRAP 库存流水。
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {canManage && waste.status !== WasteStatus.DISPOSED ? (
        <Card>
          <CardHeader>
            <CardTitle>推进处置流程</CardTitle>
            <CardDescription>
              仅安全员或管理员可操作；服务端按 GENERATED → TEMP_STORED →
              HANDED_OVER → DISPOSED 顺序校验，不能跳步。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {waste.status === WasteStatus.GENERATED ? (
              <form
                id="waste-temp-form"
                action={advanceWasteAction}
                className="flex flex-wrap items-end gap-3"
              >
                <input type="hidden" name="wasteId" value={waste.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="waste-temp-location">暂存位置</Label>
                  <Input
                    id="waste-temp-location"
                    name="storageLocation"
                    defaultValue={waste.storageLocation ?? ""}
                    required
                  />
                </div>
                <ConfirmActionButton
                  formId="waste-temp-form"
                  label="标记暂存"
                  title="确认标记为已暂存？"
                  description="确认后废液将进入暂存状态，并记录暂存位置。"
                  confirmLabel="确认暂存"
                  variant="default"
                  confirmVariant="default"
                />
              </form>
            ) : null}

            {waste.status === WasteStatus.TEMP_STORED ? (
              <form
                id="waste-handover-form"
                action={advanceWasteAction}
                className="grid gap-4 md:grid-cols-3"
              >
                <input type="hidden" name="wasteId" value={waste.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="waste-handover-date">移交日期</Label>
                  <Input
                    id="waste-handover-date"
                    name="handoverDate"
                    type="date"
                    defaultValue={today}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-company">处置单位</Label>
                  <Input id="waste-company" name="disposalCompany" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-receiver">接收人</Label>
                  <Input id="waste-receiver" name="receiver" required />
                </div>
                <div className="md:col-span-3">
                  <ConfirmActionButton
                    formId="waste-handover-form"
                    label="移交处置"
                    title="确认移交处置单位？"
                    description="确认后废液将标记为已移交，请核对处置单位、接收人与移交日期。"
                    confirmLabel="确认移交"
                    variant="default"
                    confirmVariant="default"
                  />
                </div>
              </form>
            ) : null}

            {waste.status === WasteStatus.HANDED_OVER ? (
              <form
                id="waste-dispose-form"
                action={advanceWasteAction}
                className="grid gap-4 md:grid-cols-3"
              >
                <input type="hidden" name="wasteId" value={waste.id} />
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="waste-method">处置方式</Label>
                  <Input id="waste-method" name="disposalMethod" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="waste-disposal-date">处置日期</Label>
                  <Input
                    id="waste-disposal-date"
                    name="disposalDate"
                    type="date"
                    defaultValue={today}
                    required
                  />
                </div>
                <div className="md:col-span-3">
                  <ConfirmActionButton
                    formId="waste-dispose-form"
                    label="确认处置"
                    title="确认完成废液处置？"
                    description="确认后废液状态变为已处置且不可回退；关联的过期批次将同步关闭预警并锁定为已处置。"
                    confirmLabel="确认处置"
                    variant="default"
                    confirmVariant="destructive"
                  />
                </div>
              </form>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {!canManage && waste.status !== WasteStatus.DISPOSED ? (
        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          当前账号仅可查看废液记录；暂存、移交与处置需由安全员或管理员操作。
        </div>
      ) : null}

      {waste.status === WasteStatus.DISPOSED ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400">
          该废液记录已完成处置。
          {waste.batch && waste.batch.status !== "DISPOSED"
            ? " 关联批次未过期，本次处置不会自动修改批次状态。"
            : ""}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" />
            处置时间线
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-5 border-l border-border pl-6">
            {timeline.map((item, index) => (
              <li
                key={`${item.label}-${item.time.getTime()}-${index}`}
                className="relative"
              >
                <span className="absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-background bg-primary" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(item.time, "yyyy-MM-dd HH:mm")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.description}
                </p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
