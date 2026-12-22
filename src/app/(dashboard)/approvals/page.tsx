import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "审批待办 | 实验室危险化学品管理平台",
};

export default async function ApprovalsPage() {
  await requirePermission(PERMISSIONS.APPROVAL_READ);

  return (
    <ModulePlaceholder
      title="审批待办"
      description="教师审批与安全员复核危险化学品领用申请，并保留审批记录。"
    />
  );
}
