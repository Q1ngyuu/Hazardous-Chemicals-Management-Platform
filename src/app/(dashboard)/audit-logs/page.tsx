import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "审计日志 | 实验室危险化学品管理平台",
};

export default async function AuditLogsPage() {
  await requirePermission(PERMISSIONS.AUDIT_READ);

  return (
    <ModulePlaceholder
      title="审计日志"
      description="查看关键写操作的操作人、时间、对象与变更详情。"
    />
  );
}
