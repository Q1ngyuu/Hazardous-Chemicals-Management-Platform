"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { invalidateRbacCache, PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";

const roleSchema = z.enum([
  Role.STUDENT,
  Role.TEACHER,
  Role.SAFETY_OFFICER,
  Role.ADMIN,
]);

export async function saveRolePermissionsAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_ROLE);
  const parsedRole = roleSchema.safeParse(formData.get("role"));
  if (!parsedRole.success) {
    redirect("/admin/permissions?error=invalid");
  }

  const role = parsedRole.data;
  const validPermissions = await prisma.permission.findMany({
    select: { code: true },
  });
  const validCodes = new Set(
    validPermissions.map((permission) => permission.code),
  );
  const selectedCodes = new Set(
    formData
      .getAll("permissionCodes")
      .filter((value): value is string => typeof value === "string")
      .filter((code) => validCodes.has(code)),
  );

  // 管理员必须保留“权限配置”权限，避免误操作后无法恢复权限配置页面。
  if (role === Role.ADMIN) {
    selectedCodes.add(PERMISSIONS.ADMIN_ROLE);
  }

  const permissionCodes = [...selectedCodes].sort();
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { role } });
    if (permissionCodes.length > 0) {
      await tx.rolePermission.createMany({
        data: permissionCodes.map((permissionCode) => ({
          role,
          permissionCode,
        })),
      });
    }

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action: AUDIT_ACTIONS.PERMISSION_UPDATE,
      targetType: "Role",
      targetId: role,
      detail: {
        role,
        permissionCodes,
      },
      ip,
    });
  });

  invalidateRbacCache(role);
  revalidatePath("/admin/permissions");
  revalidatePath("/", "layout");
  redirect(
    `/admin/permissions?role=${encodeURIComponent(role)}&message=saved`,
  );
}
