import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "使用登记 | 实验室危险化学品管理平台",
};

export default async function UsagePage() {
  await requirePermission(PERMISSIONS.USAGE_READ);

  return (
    <ModulePlaceholder
      title="使用登记"
      description="登记危险化学品实际使用量与剩余回库量，形成使用留痕。"
    />
  );
}
