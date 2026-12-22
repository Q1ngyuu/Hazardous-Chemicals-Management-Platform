import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Role } from "@/generated/prisma/client";
import { getUserPermissionCodes, requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/role-labels";

export const metadata: Metadata = {
  title: "工作台 | 实验室危险化学品管理平台",
};

const ROLE_ACTIONS: Record<
  Role,
  Array<{
    href: string;
    label: string;
    description: string;
    permissions: string[];
  }>
> = {
  STUDENT: [
    {
      href: "/requisitions",
      label: "我的领用申请",
      description: "查看领用进度与历史记录",
      permissions: ["requisition:read"],
    },
    {
      href: "/usage",
      label: "使用登记",
      description: "登记实际用量与剩余回库",
      permissions: ["usage:read"],
    },
    {
      href: "/waste",
      label: "废液登记",
      description: "登记实验废液的产生与暂存",
      permissions: ["waste:read"],
    },
  ],
  TEACHER: [
    {
      href: "/approvals",
      label: "审批待办",
      description: "处理学生的危化品领用申请",
      permissions: ["approval:read"],
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看库存、领用与废液统计",
      permissions: ["report:read"],
    },
    {
      href: "/warnings",
      label: "过期预警",
      description: "关注临期与过期批次",
      permissions: ["warning:read"],
    },
  ],
  SAFETY_OFFICER: [
    {
      href: "/approvals",
      label: "安全复核",
      description: "复核管制级与高危级申请",
      permissions: ["approval:read"],
    },
    {
      href: "/warnings",
      label: "预警处置",
      description: "处理临期、过期批次",
      permissions: ["warning:read"],
    },
    {
      href: "/waste",
      label: "废液回收",
      description: "管理废液暂存、移交与处置",
      permissions: ["waste:read"],
    },
  ],
  ADMIN: [
    {
      href: "/admin",
      label: "后台管理",
      description: "用户、角色权限与审批规则配置",
      permissions: ["admin:user", "admin:role", "admin:rule"],
    },
    {
      href: "/audit-logs",
      label: "审计日志",
      description: "查看关键操作留痕",
      permissions: ["audit:read"],
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看平台运行数据",
      permissions: ["report:read"],
    },
  ],
};

export default async function DashboardPage() {
  const user = await requireUser();
  const granted = new Set(await getUserPermissionCodes(user.role));
  const actions = ROLE_ACTIONS[user.role].filter((action) =>
    action.permissions.some((permission) => granted.has(permission)),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">工作台</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          欢迎回来，{user.name}。请从下方快捷入口或左侧导航进入业务模块。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            当前登录账号
          </CardTitle>
          <CardDescription>
            系统已按当前角色加载可访问的功能菜单
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          <div>
            <p className="text-muted-foreground">姓名</p>
            <p className="mt-0.5 font-medium">{user.name}</p>
          </div>
          <div>
            <p className="text-muted-foreground">用户名</p>
            <p className="mt-0.5 font-medium">@{user.username}</p>
          </div>
          <div>
            <p className="text-muted-foreground">角色</p>
            <Badge variant="secondary" className="mt-0.5">
              {ROLE_LABELS[user.role]}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">快捷入口</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            以下入口根据当前角色权限展示
          </p>
        </div>

        {actions.length === 0 ? (
          <p className="rounded-xl border bg-background p-4 text-sm text-muted-foreground">
            当前账号暂无更多可用入口，请联系管理员检查角色权限。
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {actions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="group rounded-xl border bg-background p-4 transition-colors hover:border-primary/40 hover:bg-muted/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{action.label}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {action.description}
                  </p>
                </div>
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        当前已完成登录认证、服务端会话与角色权限菜单；各业务模块将在后续步骤中逐步实现。
      </p>
    </div>
  );
}
