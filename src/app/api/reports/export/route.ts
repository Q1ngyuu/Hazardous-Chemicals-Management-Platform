import { format } from "date-fns";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { REQUISITION_STATUS_LABELS } from "@/lib/status-labels";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",");
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("未登录", { status: 401 });
  }
  if (!(await hasPermission(user, PERMISSIONS.REPORT_EXPORT))) {
    return new Response("无权限", { status: 403 });
  }

  const requisitions = await prisma.requisition.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      requisitionNo: true,
      quantity: true,
      unit: true,
      status: true,
      purpose: true,
      createdAt: true,
      applicant: { select: { name: true, username: true } },
      chemical: { select: { name: true, code: true } },
      batch: { select: { batchNo: true } },
    },
  });

  const lines = [
    csvRow([
      "申请单号",
      "申请人",
      "用户名",
      "化学品编码",
      "化学品名称",
      "批次号",
      "数量",
      "单位",
      "状态",
      "用途",
      "提交时间",
    ]),
    ...requisitions.map((requisition) =>
      csvRow([
        requisition.requisitionNo,
        requisition.applicant.name,
        requisition.applicant.username,
        requisition.chemical.code,
        requisition.chemical.name,
        requisition.batch.batchNo,
        requisition.quantity.toFixed(3),
        requisition.unit,
        REQUISITION_STATUS_LABELS[requisition.status],
        requisition.purpose,
        format(requisition.createdAt, "yyyy-MM-dd HH:mm:ss"),
      ]),
    ),
  ];

  return new Response(`\uFEFF${lines.join("\r\n")}`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="requisitions-${format(
        new Date(),
        "yyyyMMdd-HHmmss",
      )}.csv"`,
    },
  });
}
