import type { ReactNode } from "react";

import { requireAnyPermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAnyPermission([
    PERMISSIONS.ADMIN_USER,
    PERMISSIONS.ADMIN_ROLE,
    PERMISSIONS.ADMIN_RULE,
  ]);

  return children;
}
