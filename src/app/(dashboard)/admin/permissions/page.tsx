import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { saveRolePermissionsAction } from "@/actions/admin-permissions";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Role } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  PERMISSIONS,
  PERMISSION_MODULE_LABELS,
} from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "权限配置 | 实验室危险化学品管理平台",
};

const ROLES = Object.values(Role);

function isRole(value: string | undefined): value is Role {
  return Boolean(value && ROLES.includes(value as Role));
}

export default async function AdminPermissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; message?: string; error?: string }>;
}) {
  await requirePermission(PERMISSIONS.ADMIN_ROLE);
  const params = await searchParams;
  const role: Role = isRole(params.role) ? params.role : Role.STUDENT;

  const [permissions, rolePermissions] = await Promise.all([
    prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { code: "asc" }],
      select: {
        code: true,
        name: true,
        module: true,
        description: true,
      },
    }),
    prisma.rolePermission.findMany({
      where: { role },
      select: { permissionCode: true },
    }),
  ]);

  const assigned = new Set(
    rolePermissions.map((permission) => permission.permissionCode),
  );
  const grouped = new Map<string, typeof permissions>();
  for (const permission of permissions) {
    const group = grouped.get(permission.module) ?? [];
    group.push(permission);
    grouped.set(permission.module, group);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">权限配置</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          按角色勾选权限码。保存后立即失效服务端权限缓存，对应角色刷新页面即可生效。
        </p>
      </div>

      {params.message === "saved" ? (
        <div
          role="alert"
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400"
        >
          {ROLE_LABELS[role]}权限已保存
        </div>
      ) : null}

      {params.error === "invalid" ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          请求参数无效
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {ROLES.map((item) => (
          <Link
            key={item}
            href={`/admin/permissions?role=${item}`}
            className={cn(
              buttonVariants({
                variant: item === role ? "default" : "outline",
                size: "sm",
              }),
            )}
          >
            {ROLE_LABELS[item]}
          </Link>
        ))}
      </div>

      <form action={saveRolePermissionsAction}>
        <input type="hidden" name="role" value={role} />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4" />
              {ROLE_LABELS[role]}权限
            </CardTitle>
            <CardDescription>
              当前共勾选 {assigned.size} 项权限。管理员角色必须保留“权限配置”权限。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {[...grouped.entries()].map(([module, items]) => (
              <section key={module} className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold">
                    {PERMISSION_MODULE_LABELS[module] ?? module}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    模块标识：{module}
                  </p>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {items.map((permission) => {
                    const locked =
                      role === Role.ADMIN &&
                      permission.code === PERMISSIONS.ADMIN_ROLE;

                    return (
                      <label
                        key={permission.code}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors hover:bg-muted/40",
                          locked && "cursor-not-allowed opacity-70",
                        )}
                      >
                        <input
                          type="checkbox"
                          name="permissionCodes"
                          value={permission.code}
                          defaultChecked={assigned.has(permission.code)}
                          disabled={locked}
                          className="mt-0.5 size-4 accent-primary"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {permission.name}
                          </span>
                          <span className="block font-mono text-xs text-muted-foreground">
                            {permission.code}
                          </span>
                          {permission.description ? (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {permission.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className="flex justify-end border-t pt-4">
              <FormSubmitButton pendingText="保存中...">
                保存权限
              </FormSubmitButton>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
