import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { BarChart3, Download } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertStatus,
  BatchStatus,
  RequisitionStatus,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVELS,
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  BATCH_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "统计报表 | 实验室危险化学品管理平台",
};

export default async function ReportsPage() {
  const user = await requirePermission(PERMISSIONS.REPORT_READ);
  const canExport = await hasPermission(user, PERMISSIONS.REPORT_EXPORT);

  const [
    chemicalCount,
    batchCount,
    requisitionCount,
    usageCount,
    wasteCount,
    openAlertCount,
    requisitionByStatus,
    chemicalByHazard,
    batchByStatus,
  ] = await Promise.all([
    prisma.chemical.count(),
    prisma.batch.count(),
    prisma.requisition.count(),
    prisma.usageRecord.count(),
    prisma.wasteRecord.count(),
    prisma.alert.count({ where: { status: AlertStatus.OPEN } }),
    prisma.requisition.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.chemical.groupBy({
      by: ["hazardLevel"],
      _count: { _all: true },
    }),
    prisma.batch.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  const requisitionMap = new Map(
    requisitionByStatus.map((item) => [item.status, item._count._all]),
  );
  const hazardMap = new Map(
    chemicalByHazard.map((item) => [item.hazardLevel, item._count._all]),
  );
  const batchMap = new Map(
    batchByStatus.map((item) => [item.status, item._count._all]),
  );

  const cards = [
    { label: "化学品", value: chemicalCount, unit: "种" },
    { label: "批次", value: batchCount, unit: "个" },
    { label: "领用申请", value: requisitionCount, unit: "条" },
    { label: "使用记录", value: usageCount, unit: "条" },
    { label: "废液记录", value: wasteCount, unit: "条" },
    { label: "未处理预警", value: openAlertCount, unit: "条" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">统计报表</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            汇总化学品、批次、领用、使用与废液数据；报表数据按当前页面访问时间生成。
          </p>
        </div>
        {canExport ? (
          <Link
            href="/api/reports/export"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Download className="size-4" />
            导出领用明细 CSV
          </Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardDescription>{card.label}</CardDescription>
              <CardTitle className="text-2xl">
                {card.value}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {card.unit}
                </span>
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="size-4" />
              领用申请状态分布
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.values(RequisitionStatus).map((status) => (
              <div key={status} className="flex justify-between">
                <span>{REQUISITION_STATUS_LABELS[status]}</span>
                <span className="font-medium">
                  {requisitionMap.get(status) ?? 0}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>化学品等级分布</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {HAZARD_LEVELS.map((level) => (
              <div key={level} className="flex justify-between">
                <span>{HAZARD_LEVEL_LABELS[level]}</span>
                <span className="font-medium">
                  {hazardMap.get(level) ?? 0}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>批次状态分布</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.values(BatchStatus).map((status) => (
              <div key={status} className="flex justify-between">
                <span>{BATCH_STATUS_LABELS[status]}</span>
                <span className="font-medium">
                  {batchMap.get(status) ?? 0}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground">
        报表生成时间：{format(new Date(), "yyyy-MM-dd HH:mm")}
      </p>
    </div>
  );
}
