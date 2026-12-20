import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";

export const metadata: Metadata = {
  title: "后台管理 | 实验室危险化学品管理平台",
};

export default function AdminPage() {
  return (
    <ModulePlaceholder
      title="后台管理"
      description="管理用户账号、角色权限、审批链与领用额度规则。"
    />
  );
}
