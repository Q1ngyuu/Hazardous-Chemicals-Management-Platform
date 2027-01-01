import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ListChecks,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getUserPermissionCodes, requireAnyPermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "后台管理 | 实验室危险化学品管理平台",
};

export default async function AdminPage() {
  const user = await requireAnyPermission([
    PERMISSIONS.ADMIN_USER,
    PERMISSIONS.ADMIN_ROLE,
    PERMISSIONS.ADMIN_RULE,
  ]);
  const granted = new Set(await getUserPermissionCodes(user.role));

  const cards = [
    {
      href: "/admin/users",
      title: "用户管理",
      description:
        "搜索与分页查看用户、新增账号、启用/禁用账号、重置密码。",
      permission: PERMISSIONS.ADMIN_USER,
      icon: UsersRound,
    },
    {
      href: "/admin/permissions",
      title: "权限配置",
      description:
        "按角色勾选或取消权限码，控制菜单与页面访问权限。",
      permission: PERMISSIONS.ADMIN_ROLE,
      icon: ShieldCheck,
    },
    {
      href: "/admin/rules",
      title: "规则配置",
      description:
        "维护各危化品等级的审批链以及等级 × 角色的领用额度。",
      permission: PERMISSIONS.ADMIN_RULE,
      icon: ListChecks,
    },
  ].filter((card) => granted.has(card.permission));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">后台管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理用户账号、角色权限、审批链与领用额度规则。
        </p>
      </div>

      {cards.length === 0 ? (
        <p className="rounded-xl border bg-background p-4 text-sm text-muted-foreground">
          当前账号暂无后台管理权限。
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.href} href={card.href} className="group">
                <Card className="h-full transition-colors group-hover:border-primary/40 group-hover:bg-muted/40">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <Icon className="size-4" />
                        {card.title}
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
