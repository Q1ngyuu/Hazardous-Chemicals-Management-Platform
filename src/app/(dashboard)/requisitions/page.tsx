import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "领用申请 | 实验室危险化学品管理平台",
};

export default async function RequisitionsPage() {
  await requirePermission(PERMISSIONS.REQUISITION_READ);

  return (
    <ModulePlaceholder
      title="领用申请"
      description="提交与查看危险化学品领用申请，跟踪审批、领用与使用状态。"
    />
  );
}
