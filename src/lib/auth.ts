import { cache } from "react";
import { forbidden, redirect } from "next/navigation";

import { auth, signOut } from "@/auth";
import { UserStatus, type Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getRolePermissionCodes, hasPermission } from "@/lib/rbac";

export type CurrentUser = {
  id: string;
  username: string;
  name: string;
  role: Role;
};

/**
 * 读取当前登录用户，并确认账号仍存在且处于启用状态。
 * 每次请求内使用 React cache 去重，避免布局与页面重复查询。
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      status: true,
      sessionVersion: true,
    },
  });

  if (
    !user ||
    user.status !== UserStatus.ACTIVE ||
    user.sessionVersion !== session.user.sessionVersion
  ) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  };
});

/**
 * 要求已登录，未登录时跳转登录页。
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

/**
 * 要求当前用户属于指定角色之一，否则渲染 403 页面。
 */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();

  if (!roles.includes(user.role)) {
    forbidden();
  }

  return user;
}

/**
 * 要求当前用户拥有指定权限码，否则渲染 403 页面。
 */
export async function requirePermission(code: string): Promise<CurrentUser> {
  const user = await requireUser();

  if (!(await hasPermission(user, code))) {
    forbidden();
  }

  return user;
}

/**
 * 要求当前用户至少拥有给定权限码之一，否则渲染 403 页面。
 */
export async function requireAnyPermission(
  codes: string[],
): Promise<CurrentUser> {
  const user = await requireUser();
  const granted = new Set(await getUserPermissionCodes(user.role));

  if (!codes.some((code) => granted.has(code))) {
    forbidden();
  }

  return user;
}

/**
 * 获取指定角色当前拥有的权限码，供界面导航按权限展示使用。
 * 真正的安全校验仍由 requirePermission / requireRole 在服务端完成。
 */
export async function getUserPermissionCodes(role: Role): Promise<string[]> {
  const permissions = await getRolePermissionCodes(role);
  return [...permissions].sort();
}

/**
 * 退出登录，清理会话 cookie 并回到登录页。
 */
export async function logout(): Promise<void> {
  "use server";

  await signOut({ redirectTo: "/login" });
}
