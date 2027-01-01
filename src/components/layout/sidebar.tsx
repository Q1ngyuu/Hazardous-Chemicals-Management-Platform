"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartColumn,
  ClipboardList,
  FilePenLine,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Recycle,
  ScrollText,
  Settings,
  Siren,
  X,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permissions: string[];
};

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "工作台",
    icon: LayoutDashboard,
    permissions: [],
  },
  {
    href: "/chemicals",
    label: "化学品",
    icon: FlaskConical,
    permissions: ["chemical:read"],
  },
  {
    href: "/batches",
    label: "批次库存",
    icon: Package,
    permissions: ["batch:read"],
  },
  {
    href: "/requisitions",
    label: "领用申请",
    icon: ClipboardList,
    permissions: ["requisition:read"],
  },
  {
    href: "/approvals",
    label: "审批待办",
    icon: ListChecks,
    permissions: ["approval:read"],
  },
  {
    href: "/usage",
    label: "使用登记",
    icon: FilePenLine,
    permissions: ["usage:read"],
  },
  {
    href: "/waste",
    label: "废液回收",
    icon: Recycle,
    permissions: ["waste:read"],
  },
  {
    href: "/warnings",
    label: "过期预警",
    icon: Siren,
    permissions: ["warning:read"],
  },
  {
    href: "/reports",
    label: "统计报表",
    icon: ChartColumn,
    permissions: ["report:read"],
  },
  {
    href: "/audit-logs",
    label: "审计日志",
    icon: ScrollText,
    permissions: ["audit:read"],
  },
  {
    href: "/admin",
    label: "后台管理",
    icon: Settings,
    permissions: ["admin:user", "admin:role", "admin:rule"],
  },
];

export function Sidebar({
  permissionCodes,
  collapsed = false,
  onToggle,
  onClose,
  onNavigate,
}: {
  permissionCodes: string[];
  collapsed?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const permissions = new Set(permissionCodes);
  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      item.permissions.length === 0 ||
      item.permissions.some((permission) => permissions.has(permission)),
  );

  return (
    <>
      <div
        className={cn(
          "flex h-14 items-center gap-2.5 border-b px-4",
          collapsed && "justify-center px-2",
        )}
      >
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <FlaskConical className="size-4" />
        </div>
        {!collapsed ? (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">危化品管理平台</p>
            <p className="truncate text-[11px] text-muted-foreground">
              实验室安全管理
            </p>
          </div>
        ) : null}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导航菜单"
            className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        ) : null}
      </div>

      <nav
        aria-label="主导航"
        className="flex-1 space-y-1 overflow-y-auto p-3"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                collapsed && "justify-center px-0",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
        })}
      </nav>

      {!collapsed ? (
        <div className="border-t px-4 py-3 text-[11px] text-muted-foreground">
          实验室危险化学品全生命周期管理
        </div>
      ) : null}
    </>
  );
}
