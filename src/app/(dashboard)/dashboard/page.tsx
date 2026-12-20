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
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/role-labels";

export const metadata: Metadata = {
  title: "工作台 | 实验室危险化学品管理平台",
};

const ROLE_ACTIONS: Record<
  Role,
  Array<{ href: string; label: string; description: string }>
> = {
  STUDENT: [
    {
      href: "/requisitions",
      label: "我的领用申请",
      description: "查看领用进度与历史记录",
    },
    {
      href: "/usage",
      label: "使用登记",
      description: "登记实际用量与剩余回库",
    },
    {
      href: "/waste",
      label: "废液登记",
      description: "登记实验废液的产生与暂存",
    },
  ],
  TEACHER: [
    {
      href: "/approvals",
      label: "审批待办",
      description: "处理学生的危化品领用申请",
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看库存、领用与废液统计",
    },
    {
      href: "/warnings",
      label: "过期预警",
      description: "关注临期与过期批次",
    },
  ],
  SAFETY_OFFICER: [
    {
      href: "/approvals",
      label: "安全复核",
      description: "复核管制级与高危级申请",
    },
    {
      href: "/warnings",
      label: "预警处置",
      description: "处理临期、过期批次",
    },
    {
      href: "/waste",
      label: "废液回收",
      description: "管理废液暂存、移交与处置",
    },
  ],
  ADMIN: [
    {
      href: "/admin",
      label: "后台管理",
      description: "用户、角色权限与审批规则配置",
    },
    {
      href: "/audit-logs",
      label: "审计日志",
      description: "查看关键操作留痕",
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看平台运行数据",
    },
  ],
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { error } = await searchParams;
  const actions = ROLE_ACTIONS[user.role];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">工作台</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          欢迎回来，{user.name}。请从下方快捷入口或左侧导航进入业务模块。
        </p>
      </div>

      {error === "forbidden" ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          当前账号无权访问该页面，如有疑问请联系管理员。
        </div>
      ) : null}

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
            以下入口根据当前角色展示
          </p>
        </div>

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
