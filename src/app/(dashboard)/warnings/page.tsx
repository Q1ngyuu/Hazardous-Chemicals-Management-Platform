import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "过期预警 | 实验室危险化学品管理平台",
};

export default async function WarningsPage() {
  await requirePermission(PERMISSIONS.WARNING_READ);

  return (
    <ModulePlaceholder
      title="过期预警"
      description="查看批次级 L1 临期提示、L2 临近过期预警与 L3 过期锁定信息。"
    />
  );
}
