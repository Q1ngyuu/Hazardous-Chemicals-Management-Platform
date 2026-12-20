import type { ReactNode } from "react";

import { Role } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole(Role.ADMIN);

  return children;
}
