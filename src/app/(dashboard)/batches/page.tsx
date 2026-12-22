import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "批次库存 | 实验室危险化学品管理平台",
};

export default async function BatchesPage() {
  await requirePermission(PERMISSIONS.BATCH_READ);

  return (
    <ModulePlaceholder
      title="批次库存"
      description="管理批次入库、库存余量、库位与批次状态。"
    />
  );
}
