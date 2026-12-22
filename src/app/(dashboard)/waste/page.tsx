import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "废液回收 | 实验室危险化学品管理平台",
};

export default async function WastePage() {
  await requirePermission(PERMISSIONS.WASTE_READ);

  return (
    <ModulePlaceholder
      title="废液回收"
      description="登记废液的产生、暂存、移交与处置，形成从领用到废弃的闭环记录。"
    />
  );
}
