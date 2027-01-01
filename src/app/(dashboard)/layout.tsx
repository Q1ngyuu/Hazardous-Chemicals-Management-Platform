import type { ReactNode } from "react";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getUserPermissionCodes, requireUser } from "@/lib/auth";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const permissionCodes = await getUserPermissionCodes(user.role);

  return (
    <DashboardShell user={user} permissionCodes={permissionCodes}>
      {children}
    </DashboardShell>
  );
}
