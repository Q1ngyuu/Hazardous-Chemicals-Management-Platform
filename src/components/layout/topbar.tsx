"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, Menu } from "lucide-react";

import { logoutAction } from "@/actions/auth";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { Badge } from "@/components/ui/badge";
import type { CurrentUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/role-labels";

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "工作台",
  chemicals: "化学品",
  batches: "批次库存",
  requisitions: "领用申请",
  approvals: "审批待办",
  usage: "使用登记",
  waste: "废液回收",
  warnings: "过期预警",
  reports: "统计报表",
  "audit-logs": "审计日志",
  admin: "后台管理",
  users: "用户管理",
  permissions: "权限配置",
  rules: "规则配置",
  new: "新增",
  edit: "编辑",
};

function breadcrumbs(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  const items: Array<{ label: string; href: string }> = [];
  if (segments[0] === "dashboard") {
    items.push({ label: "工作台", href: "/dashboard" });
  } else {
    items.push({ label: "工作台", href: "/dashboard" });
  }
  let path = "";
  for (const segment of segments) {
    path += `/${segment}`;
    if (segment === "dashboard") {
      continue;
    }
    items.push({
      label: SEGMENT_LABELS[segment] ?? "详情",
      href: path,
    });
  }
  return items;
}

export function Topbar({
  user,
  onMenuClick,
}: {
  user: CurrentUser;
  onMenuClick: () => void;
}) {
  const pathname = usePathname();
  const items = breadcrumbs(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="打开导航菜单"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
        >
          <Menu className="size-4" />
        </button>
        <nav
          aria-label="面包屑"
          className="flex min-w-0 items-center gap-1 overflow-hidden text-sm text-muted-foreground"
        >
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <span key={`${item.href}-${index}`} className="flex min-w-0 items-center gap-1">
                {index > 0 ? (
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                ) : null}
                {last ? (
                  <span
                    aria-current="page"
                    className="truncate font-medium text-foreground"
                  >
                    {item.label}
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    className="truncate hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground sm:hidden"
          title={user.name}
          aria-label={`当前用户：${user.name}`}
        >
          {user.name.slice(0, 1)}
        </span>
        <div className="hidden text-right leading-tight sm:block">
          <p className="text-sm font-medium">{user.name}</p>
          <p className="text-xs text-muted-foreground">@{user.username}</p>
        </div>
        <Badge variant="secondary" className="hidden sm:inline-flex">
          {ROLE_LABELS[user.role]}
        </Badge>
        <form action={logoutAction}>
          <FormSubmitButton
            variant="outline"
            size="sm"
            pendingText="退出中..."
            aria-label="退出登录"
          >
            <LogOut className="size-3.5" />
            <span className="hidden sm:inline">退出登录</span>
          </FormSubmitButton>
        </form>
      </div>
    </header>
  );
}
