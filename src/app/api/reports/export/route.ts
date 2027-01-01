import { format } from "date-fns";

import { getCurrentUser } from "@/lib/auth";
import { getAuditIp } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import {
  getReportData,
  parseReportFilters,
  type ReportType,
} from "@/lib/services/report.service";
import {
  ALERT_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
  WASTE_STATUS_LABELS,
} from "@/lib/status-labels";

const REPORT_TYPES: ReportType[] = [
  "inventory",
  "requisition",
  "warning",
  "waste",
];

function isReportType(value: string | null): value is ReportType {
  return value !== null && REPORT_TYPES.includes(value as ReportType);
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",");
}

function csvText(rows: unknown[][]): string {
  return `\uFEFF${rows.map(csvRow).join("\r\n")}`;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("未登录", { status: 401 });
  }
  if (!(await hasPermission(user, PERMISSIONS.REPORT_EXPORT))) {
    return new Response("无权限", { status: 403 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  if (!isReportType(type)) {
    return new Response(
      "无效的报表类型，应为 inventory|requisition|warning|waste",
      { status: 400 },
    );
  }

  const filters = parseReportFilters({
    start: url.searchParams.get("start") ?? undefined,
    end: url.searchParams.get("end") ?? undefined,
    chemicalId: url.searchParams.get("chemicalId") ?? undefined,
    batchId: url.searchParams.get("batchId") ?? undefined,
    person: url.searchParams.get("person") ?? undefined,
    hazardLevel: url.searchParams.get("hazardLevel") ?? undefined,
  });
  const report = await getReportData(filters);

  let rows: unknown[][];
  if (type === "inventory") {
    rows = [
      [
        "化学品编码",
        "化学品名称",
        "危险等级",
        "批次数",
        "在库总量",
        "单位",
        "临期批次数",
        "过期批次数",
      ],
      ...report.inventory.map((row) => [
        row.chemicalCode,
        row.chemicalName,
        row.hazardLevel,
        row.batchCount,
        row.inStockQuantity,
        row.unit,
        row.nearExpiryCount,
        row.expiredCount,
      ]),
    ];
  } else if (type === "requisition") {
    rows = [
      [
        "月份",
        "化学品",
        "申请数",
        "批准数",
        "领用数量",
        "单位",
        "驳回数",
      ],
      ...report.requisition.rows.map((row) => [
        row.month,
        row.chemicalName,
        row.applicationCount,
        row.approvedCount,
        row.issuedQuantity,
        row.unit,
        row.rejectedCount,
      ]),
      [
        "合计",
        "",
        report.requisition.summary.applicationCount,
        report.requisition.summary.approvedCount,
        "",
        "",
        report.requisition.summary.rejectedCount,
      ],
    ];
  } else if (type === "warning") {
    rows = [
      [
        "预警等级",
        ALERT_STATUS_LABELS.OPEN,
        ALERT_STATUS_LABELS.ACKNOWLEDGED,
        ALERT_STATUS_LABELS.RESOLVED,
        "合计",
      ],
      ...report.warning.rows.map((row) => [
        WARNING_LEVEL_LABELS[row.level],
        row.open,
        row.acknowledged,
        row.resolved,
        row.total,
      ]),
      [
        "合计",
        report.warning.totals.open,
        report.warning.totals.acknowledged,
        report.warning.totals.resolved,
        report.warning.totals.total,
      ],
    ];
  } else {
    rows = [
      [
        "类别",
        WASTE_STATUS_LABELS.GENERATED,
        WASTE_STATUS_LABELS.TEMP_STORED,
        WASTE_STATUS_LABELS.HANDED_OVER,
        WASTE_STATUS_LABELS.DISPOSED,
        "合计",
      ],
      ...report.waste.rows.map((row) => [
        row.category,
        row.generated,
        row.tempStored,
        row.handedOver,
        row.disposed,
        row.total,
      ]),
      [
        "合计",
        report.waste.totals.generated,
        report.waste.totals.tempStored,
        report.waste.totals.handedOver,
        report.waste.totals.disposed,
        report.waste.totals.total,
      ],
    ];
  }

  const ip = await getAuditIp();
  await prisma.$transaction(async (tx) => {
    await writeAudit(tx, {
      userId: user.id,
      userName: user.name,
      role: user.role,
      module: "报表",
      action: AUDIT_ACTIONS.REPORT_EXPORT,
      targetType: "Report",
      targetId: type,
      detail: {
        type,
        start: filters.startDate
          ? format(filters.startDate, "yyyy-MM-dd")
          : null,
        end: filters.endDate
          ? format(filters.endDate, "yyyy-MM-dd")
          : null,
        chemicalId: filters.chemicalId,
        batchId: filters.batchId,
        person: filters.person || null,
        hazardLevel: filters.hazardLevel,
        rowCount: rows.length - 1,
      },
      ip,
    });
  });

  return new Response(csvText(rows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type}-report-${format(
        new Date(),
        "yyyyMMdd-HHmmss",
      )}.csv"`,
    },
  });
}
