import { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";

export type PermissionAdminActor = {
  id: string;
  name: string;
  role: Role;
};

export async function saveRolePermissions(input: {
  actor: PermissionAdminActor;
  role: Role;
  permissionCodes: string[];
  ip: string;
}): Promise<{ permissionCodes: string[] }> {
  if (!(await hasPermission(input.actor, PERMISSIONS.ADMIN_ROLE))) {
    throw new BusinessError("当前账号没有权限配置权限");
  }

  return prisma.$transaction(async (tx) => {
    const validPermissions = await tx.permission.findMany({
      select: { code: true },
    });
    const validCodes = new Set(
      validPermissions.map((permission) => permission.code),
    );
    const selectedCodes = new Set(
      input.permissionCodes.filter((code) => validCodes.has(code)),
    );
    // 管理员必须保留“权限配置”权限，避免误操作后无法恢复。
    if (input.role === Role.ADMIN) {
      selectedCodes.add(PERMISSIONS.ADMIN_ROLE);
    }
    const permissionCodes = [...selectedCodes].sort();

    await tx.rolePermission.deleteMany({ where: { role: input.role } });
    if (permissionCodes.length > 0) {
      await tx.rolePermission.createMany({
        data: permissionCodes.map((permissionCode) => ({
          role: input.role,
          permissionCode,
        })),
      });
    }

    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action: AUDIT_ACTIONS.PERMISSION_UPDATE,
      targetType: "Role",
      targetId: input.role,
      detail: {
        role: input.role,
        permissionCodes,
      },
      ip: input.ip,
    });
    return { permissionCodes };
  });
}
