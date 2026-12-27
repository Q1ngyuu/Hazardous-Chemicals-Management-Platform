import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

import { ActionToast } from "@/components/shared/action-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  WasteCreateForm,
  type WasteBatchOption,
  type WasteUsageOption,
} from "@/components/waste/waste-create-form";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { BATCH_STATUS_LABELS } from "@/lib/status-labels";

export const metadata: Metadata = {
  title: "登记废液 | 实验室危险化学品管理平台",
};

export default async function NewWastePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.WASTE_CREATE);
  const params = await searchParams;

  const [batches, usageRecords] = await Promise.all([
    prisma.batch.findMany({
      orderBy: { batchNo: "asc" },
      select: {
        id: true,
        batchNo: true,
        status: true,
        chemical: { select: { name: true, unit: true } },
      },
    }),
    prisma.usageRecord.findMany({
      where: {
        OR: [
          { operatorId: user.id },
          { requisition: { applicantId: user.id } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        usedQuantity: true,
        usageDate: true,
        requisition: {
          select: {
            id: true,
            requisitionNo: true,
            batchId: true,
            chemical: { select: { name: true, unit: true } },
            batch: { select: { batchNo: true } },
          },
        },
      },
    }),
  ]);

  const batchOptions: WasteBatchOption[] = batches.map((batch) => ({
    id: batch.id,
    batchNo: batch.batchNo,
    chemicalName: batch.chemical.name,
    unit: batch.chemical.unit,
    statusLabel: BATCH_STATUS_LABELS[batch.status],
  }));

  const usageOptions: WasteUsageOption[] = usageRecords.map((usage) => ({
    id: usage.id,
    label: `${usage.requisition.requisitionNo} · ${usage.requisition.chemical.name} · 使用 ${usage.usedQuantity.toFixed(3)} ${usage.requisition.chemical.unit} · ${format(usage.usageDate, "yyyy-MM-dd")}`,
    chemicalName: usage.requisition.chemical.name,
    unit: usage.requisition.chemical.unit,
    batchId: usage.requisition.batchId,
  }));

  return (
    <div className="space-y-6">
      {params.error ? (
        <ActionToast
          key={`error-${params.error}`}
          tone="error"
          message={params.error}
        />
      ) : null}

      <div>
        <Link
          href="/waste"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          返回废液回收
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          登记废液 / 废弃试剂
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          可选择自己的使用记录或批次作为来源；系统会自动带出化学品名称与单位，并生成
          WF-日期-序号 的唯一编号。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>基础信息</CardTitle>
          <CardDescription>
            登记后状态为“已产生”，后续由安全员或管理员按顺序推进暂存、移交和处置。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WasteCreateForm
            batches={batchOptions}
            usageRecords={usageOptions}
            today={format(new Date(), "yyyy-MM-dd")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
