import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { BarChart3, Download } from "lucide-react";

import { FormSubmitButton } from "@/components/shared/form-submit-button";
import {
  AlertLevelBadge,
  HazardLevelBadge,
} from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVELS,
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  getReportData,
  getReportFilterOptions,
  parseReportFilters,
  type ReportFilters,
  type ReportType,
} from "@/lib/services/report.service";
import {
  ALERT_STATUS_LABELS,
  WASTE_STATUS_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "统计报表 | 实验室危险化学品管理平台",
};

const TABS: Array<{
  type: ReportType;
  label: string;
  description: string;
}> = [
  {
    type: "inventory",
    label: "库存统计",
    description:
      "按化学品统计批次数、在库总量与临期/过期批次；临期/过期按当前预警记录去重统计，库存按批次入库日期筛选。",
  },
  {
    type: "requisition",
    label: "领用统计",
    description:
      "按月份与化学品统计申请数、批准数、领用数量与驳回数；按申请提交日期筛选。",
  },
  {
    type: "warning",
    label: "预警统计",
    description:
      "按 L1/L2/L3 与当前处置状态统计预警数量；按预警检测日期筛选。",
  },
  {
    type: "waste",
    label: "废液统计",
    description:
      "按类别与状态统计废液记录数；按废液产生日期筛选。",
  },
];

function isReportType(value?: string): value is ReportType {
  return TABS.some((tab) => tab.type === value);
}

function buildQuery(
  filters: ReportFilters,
  extra?: Record<string, string | undefined>,
): URLSearchParams {
  const query = new URLSearchParams();
  if (filters.startDate) {
    query.set("start", format(filters.startDate, "yyyy-MM-dd"));
  }
  if (filters.endDate) {
    query.set("end", format(filters.endDate, "yyyy-MM-dd"));
  }
  if (filters.chemicalId) {
    query.set("chemicalId", filters.chemicalId);
  }
  if (filters.batchId) {
    query.set("batchId", filters.batchId);
  }
  if (filters.person) {
    query.set("person", filters.person);
  }
  if (filters.hazardLevel) {
    query.set("hazardLevel", filters.hazardLevel);
  }
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value) {
        query.set(key, value);
      }
    }
  }
  return query;
}

function reportHref(type: ReportType, filters: ReportFilters): string {
  const query = buildQuery(filters, { tab: type });
  return `/reports?${query.toString()}`;
}

function exportHref(type: ReportType, filters: ReportFilters): string {
  const query = buildQuery(filters, { type });
  return `/api/reports/export?${query.toString()}`;
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    start?: string;
    end?: string;
    chemicalId?: string;
    batchId?: string;
    person?: string;
    hazardLevel?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.REPORT_READ);
  const canExport = await hasPermission(user, PERMISSIONS.REPORT_EXPORT);
  const params = await searchParams;
  const tab: ReportType = isReportType(params.tab)
    ? params.tab
    : "inventory";
  const filters = parseReportFilters(params);
  const [data, options] = await Promise.all([
    getReportData(filters),
    getReportFilterOptions(),
  ]);
  const activeTab = TABS.find((item) => item.type === tab)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">统计报表</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            库存、领用、预警与废液统计；所有查询由报表服务统一执行，支持筛选与
            CSV 导出。
          </p>
        </div>
        {canExport ? (
          <Link
            href={exportHref(tab, filters)}
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Download className="size-4" />
            导出当前报表 CSV
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="size-4" />
            筛选条件
          </CardTitle>
          <CardDescription>
            日期范围按各报表的业务日期生效：库存入库日期、领用申请日期、预警检测日期、废液产生日期。
            申请人/负责人在库存与预警中筛选批次负责人，在领用中筛选申请人，在废液中筛选经手人或创建人。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
            <input type="hidden" name="tab" value={tab} />
            <div className="space-y-1.5">
              <label
                htmlFor="report-start"
                className="text-xs text-muted-foreground"
              >
                开始日期
              </label>
              <input
                id="report-start"
                type="date"
                name="start"
                defaultValue={
                  filters.startDate
                    ? format(filters.startDate, "yyyy-MM-dd")
                    : ""
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="report-end"
                className="text-xs text-muted-foreground"
              >
                结束日期
              </label>
              <input
                id="report-end"
                type="date"
                name="end"
                defaultValue={
                  filters.endDate
                    ? format(filters.endDate, "yyyy-MM-dd")
                    : ""
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="report-chemical"
                className="text-xs text-muted-foreground"
              >
                化学品
              </label>
              <select
                id="report-chemical"
                name="chemicalId"
                defaultValue={filters.chemicalId ?? ""}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部化学品</option>
                {options.chemicals.map((chemical) => (
                  <option key={chemical.id} value={chemical.id}>
                    {chemical.name}（{chemical.code}）
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="report-batch"
                className="text-xs text-muted-foreground"
              >
                批次
              </label>
              <select
                id="report-batch"
                name="batchId"
                defaultValue={filters.batchId ?? ""}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部批次</option>
                {options.batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.batchNo}（{batch.chemicalName}）
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="report-person"
                className="text-xs text-muted-foreground"
              >
                申请人/负责人
              </label>
              <input
                id="report-person"
                name="person"
                defaultValue={filters.person}
                placeholder="姓名或账号"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="report-hazard"
                className="text-xs text-muted-foreground"
              >
                危险等级
              </label>
              <select
                id="report-hazard"
                name="hazardLevel"
                defaultValue={filters.hazardLevel ?? ""}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部等级</option>
                {HAZARD_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {HAZARD_LEVEL_LABELS[level]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2 md:col-span-3 xl:col-span-6">
              <FormSubmitButton size="sm" pendingText="查询中...">
                查询
              </FormSubmitButton>
              <Link
                href={`/reports?tab=${tab}`}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                })}
              >
                重置筛选
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((item) => (
          <Link
            key={item.type}
            href={reportHref(item.type, filters)}
            role="tab"
            aria-selected={item.type === tab}
            className={cn(
              "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
              item.type === tab
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{activeTab.label}</CardTitle>
          <CardDescription>{activeTab.description}</CardDescription>
        </CardHeader>
        <CardContent>
          {tab === "inventory" ? (
            data.inventory.length === 0 ? (
              <EmptyState text="当前筛选条件下没有库存统计数据" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>化学品</TableHead>
                    <TableHead>危险等级</TableHead>
                    <TableHead className="text-right">批次数</TableHead>
                    <TableHead className="text-right">在库总量</TableHead>
                    <TableHead className="text-right">临期批次数</TableHead>
                    <TableHead className="text-right">过期批次数</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.inventory.map((row) => (
                    <TableRow key={row.chemicalId}>
                      <TableCell>
                        <p className="font-medium">{row.chemicalName}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {row.chemicalCode}
                        </p>
                      </TableCell>
                      <TableCell>
                        <HazardLevelBadge level={row.hazardLevel} />
                      </TableCell>
                      <TableCell className="text-right">
                        {row.batchCount}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.inStockQuantity} {row.unit}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.nearExpiryCount}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.expiredCount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2}>合计</TableCell>
                    <TableCell className="text-right">
                      {data.inventory.reduce(
                        (sum, row) => sum + row.batchCount,
                        0,
                      )}
                    </TableCell>
                    <TableCell className="text-right">—</TableCell>
                    <TableCell className="text-right">
                      {data.inventory.reduce(
                        (sum, row) => sum + row.nearExpiryCount,
                        0,
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.inventory.reduce(
                        (sum, row) => sum + row.expiredCount,
                        0,
                      )}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            )
          ) : null}

          {tab === "requisition" ? (
            data.requisition.rows.length === 0 ? (
              <EmptyState text="当前筛选条件下没有领用统计数据" />
            ) : (
              <>
                <p className="mb-3 text-sm text-muted-foreground">
                  申请合计 {data.requisition.summary.applicationCount} 条，批准{" "}
                  {data.requisition.summary.approvedCount} 条，驳回{" "}
                  {data.requisition.summary.rejectedCount} 条；领用数量按化学品单位分行统计。
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>月份</TableHead>
                      <TableHead>化学品</TableHead>
                      <TableHead className="text-right">申请数</TableHead>
                      <TableHead className="text-right">批准数</TableHead>
                      <TableHead className="text-right">领用数量</TableHead>
                      <TableHead className="text-right">驳回数</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.requisition.rows.map((row) => (
                      <TableRow
                        key={`${row.month}-${row.chemicalId}`}
                      >
                        <TableCell>{row.month}</TableCell>
                        <TableCell>{row.chemicalName}</TableCell>
                        <TableCell className="text-right">
                          {row.applicationCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.approvedCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.issuedQuantity} {row.unit}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.rejectedCount}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )
          ) : null}

          {tab === "warning" ? (
            data.warning.totals.total === 0 ? (
              <EmptyState text="当前筛选条件下没有预警统计数据" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>预警等级</TableHead>
                    <TableHead className="text-right">
                      {ALERT_STATUS_LABELS.OPEN}
                    </TableHead>
                    <TableHead className="text-right">
                      {ALERT_STATUS_LABELS.ACKNOWLEDGED}
                    </TableHead>
                    <TableHead className="text-right">
                      {ALERT_STATUS_LABELS.RESOLVED}
                    </TableHead>
                    <TableHead className="text-right">合计</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.warning.rows.map((row) => (
                    <TableRow key={row.level}>
                      <TableCell>
                        <AlertLevelBadge level={row.level} />
                      </TableCell>
                      <TableCell className="text-right">
                        {row.open}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.acknowledged}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.resolved}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.total}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>合计</TableCell>
                    <TableCell className="text-right">
                      {data.warning.totals.open}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.warning.totals.acknowledged}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.warning.totals.resolved}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.warning.totals.total}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            )
          ) : null}

          {tab === "waste" ? (
            data.waste.rows.length === 0 ? (
              <EmptyState text="当前筛选条件下没有废液统计数据" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>类别</TableHead>
                    <TableHead className="text-right">
                      {WASTE_STATUS_LABELS.GENERATED}
                    </TableHead>
                    <TableHead className="text-right">
                      {WASTE_STATUS_LABELS.TEMP_STORED}
                    </TableHead>
                    <TableHead className="text-right">
                      {WASTE_STATUS_LABELS.HANDED_OVER}
                    </TableHead>
                    <TableHead className="text-right">
                      {WASTE_STATUS_LABELS.DISPOSED}
                    </TableHead>
                    <TableHead className="text-right">合计</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.waste.rows.map((row) => (
                    <TableRow key={row.category}>
                      <TableCell>{row.category}</TableCell>
                      <TableCell className="text-right">
                        {row.generated}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.tempStored}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.handedOver}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.disposed}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.total}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>合计</TableCell>
                    <TableCell className="text-right">
                      {data.waste.totals.generated}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.waste.totals.tempStored}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.waste.totals.handedOver}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.waste.totals.disposed}
                    </TableCell>
                    <TableCell className="text-right">
                      {data.waste.totals.total}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            )
          ) : null}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        报表生成时间：{format(new Date(), "yyyy-MM-dd HH:mm")}
      </p>
    </div>
  );
}
