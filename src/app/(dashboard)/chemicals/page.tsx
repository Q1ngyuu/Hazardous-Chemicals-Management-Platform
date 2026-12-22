import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "化学品管理 | 实验室危险化学品管理平台",
};

export default async function ChemicalsPage() {
  await requirePermission(PERMISSIONS.CHEMICAL_READ);

  return (
    <ModulePlaceholder
      title="化学品管理"
      description="维护化学品基础信息、分类分级、保质期阈值与安全库存。"
    />
  );
}
