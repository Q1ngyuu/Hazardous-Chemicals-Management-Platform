import { hash } from "bcryptjs";

import { Role, UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";

export type AdminUserActor = {
  id: string;
  name: string;
  role: Role;
};

async function requireUserManager(actor: AdminUserActor): Promise<void> {
  if (!(await hasPermission(actor, PERMISSIONS.ADMIN_USER))) {
    throw new BusinessError("当前账号没有用户管理权限");
  }
}

export async function createUser(input: {
  actor: AdminUserActor;
  username: string;
  password: string;
  name: string;
  studentNo: string;
  role: Role;
  department: string;
  lab: string;
  ip: string;
}): Promise<{ id: string }> {
  await requireUserManager(input.actor);
  if (input.role === Role.STUDENT && !input.studentNo.trim()) {
    throw new BusinessError("学生账号必须填写学号，学生统一使用学号登录");
  }
  if (input.password.length < 6 || input.password.length > 72) {
    throw new BusinessError("初始密码长度必须为 6～72 位");
  }
  const passwordHash = await hash(input.password, 10);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: {
        OR: [
          { username: input.username },
          ...(input.studentNo ? [{ studentNo: input.studentNo }] : []),
        ],
      },
      select: { username: true, studentNo: true },
    });
    if (existing) {
      throw new BusinessError(
        existing.username === input.username
          ? "用户名已存在"
          : "学号已存在",
      );
    }

    const created = await tx.user.create({
      data: {
        username: input.username,
        passwordHash,
        name: input.name,
        studentNo: input.studentNo || null,
        role: input.role,
        department: input.department || null,
        lab: input.lab || null,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });

    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action: AUDIT_ACTIONS.USER_CREATE,
      targetType: "User",
      targetId: created.id,
      detail: {
        username: input.username,
        name: input.name,
        role: input.role,
        studentNo: input.studentNo || null,
      },
      ip: input.ip,
    });
    return { id: created.id };
  });
}

export async function toggleUserStatus(input: {
  actor: AdminUserActor;
  userId: string;
  ip: string;
}): Promise<UserStatus> {
  await requireUserManager(input.actor);

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        username: true,
        name: true,
        status: true,
      },
    });
    if (!target) {
      throw new BusinessError("用户不存在");
    }
    if (target.id === input.actor.id) {
      throw new BusinessError("不能停用当前登录管理员账号");
    }

    const nextStatus =
      target.status === UserStatus.ACTIVE
        ? UserStatus.DISABLED
        : UserStatus.ACTIVE;
    await tx.user.update({
      where: { id: target.id },
      data: {
        status: nextStatus,
        ...(nextStatus === UserStatus.DISABLED
          ? { sessionVersion: { increment: 1 } }
          : {}),
      },
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action:
        nextStatus === UserStatus.DISABLED
          ? AUDIT_ACTIONS.USER_DISABLE
          : AUDIT_ACTIONS.USER_ENABLE,
      targetType: "User",
      targetId: target.id,
      detail: {
        username: target.username,
        name: target.name,
        status: nextStatus,
      },
      ip: input.ip,
    });
    return nextStatus;
  });
}

export async function resetUserPassword(input: {
  actor: AdminUserActor;
  userId: string;
  newPassword: string;
  ip: string;
}): Promise<{ id: string }> {
  await requireUserManager(input.actor);
  if (input.newPassword.length < 6 || input.newPassword.length > 72) {
    throw new BusinessError("新密码长度必须为 6～72 位");
  }
  const passwordHash = await hash(input.newPassword, 10);

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, username: true, name: true },
    });
    if (!target) {
      throw new BusinessError("用户不存在");
    }

    await tx.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
      },
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET,
      targetType: "User",
      targetId: target.id,
      detail: {
        username: target.username,
        name: target.name,
      },
      ip: input.ip,
    });
    return { id: target.id };
  });
}
