"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { invalidateRbacCache, PERMISSIONS } from "@/lib/rbac";
import { saveRolePermissions } from "@/lib/services/permission.service";

const roleSchema = z.enum([
  Role.STUDENT,
  Role.TEACHER,
  Role.SAFETY_OFFICER,
  Role.ADMIN,
]);

const permissionCodesSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(200);

export async function saveRolePermissionsAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_ROLE);
  const parsedRole = roleSchema.safeParse(formData.get("role"));
  if (!parsedRole.success) {
    redirect("/admin/permissions?error=invalid");
  }

  const role = parsedRole.data;
  const parsedPermissionCodes = permissionCodesSchema.safeParse(
    formData.getAll("permissionCodes"),
  );
  if (!parsedPermissionCodes.success) {
    redirect("/admin/permissions?error=invalid");
  }

  const ip = await getAuditIp();
  await saveRolePermissions({
    actor: admin,
    role,
    permissionCodes: parsedPermissionCodes.data,
    ip,
  });

  invalidateRbacCache(role);
  revalidatePath("/admin/permissions");
  revalidatePath("/", "layout");
  redirect(
    `/admin/permissions?role=${encodeURIComponent(role)}&message=saved`,
  );
}
