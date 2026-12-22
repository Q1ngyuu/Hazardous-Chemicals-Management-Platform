import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "统计报表 | 实验室危险化学品管理平台",
};

export default async function ReportsPage() {
  await requirePermission(PERMISSIONS.REPORT_READ);

  return (
    <ModulePlaceholder
      title="统计报表"
      description="按化学品、批次、责任人与时间维度统计库存、领用与废液数据。"
    />
  );
}
