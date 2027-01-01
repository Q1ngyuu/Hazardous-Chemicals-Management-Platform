import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { format } from "date-fns";
import {
  ArrowRight,
  ClipboardList,
  Clock,
  FilePenLine,
  FlaskConical,
  ListChecks,
  Package,
  PackageCheck,
  Recycle,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";

import { syncWarningsAction } from "@/actions/alerts";
import { ActionToast } from "@/components/shared/action-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Role } from "@/generated/prisma/client";
import { getUserPermissionCodes, requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/role-labels";
import {
  ALERT_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
  WASTE_STATUS_LABELS,
} from "@/lib/status-labels";
import {
  getDashboardData,
  type AdminDashboardData,
  type DashboardRequisitionItem,
  type SafetyDashboardData,
  type StudentDashboardData,
  type TeacherDashboardData,
} from "@/lib/services/dashboard.service";
import type { WarningScanSummary } from "@/lib/services/warning.service";
import { cn } from "@/lib/utils";
import { getWarningSyncFlash } from "@/lib/warning-sync-flash";

export const metadata: Metadata = {
  title: "工作台 | 实验室危险化学品管理平台",
};

type QuickLink = {
  href: string;
  label: string;
  description: string;
  permissions: string[];
};

const ROLE_QUICK_LINKS: Record<Role, QuickLink[]> = {
  STUDENT: [
    {
      href: "/requisitions/new",
      label: "申请领用",
      description: "选择批次并提交新的领用申请",
      permissions: ["requisition:create"],
    },
    {
      href: "/usage",
      label: "使用登记",
      description: "登记已领用申请的实际用量与回库",
      permissions: ["usage:read"],
    },
    {
      href: "/waste/new",
      label: "废液登记",
      description: "登记实验废液的产生与暂存",
      permissions: ["waste:create"],
    },
  ],
  TEACHER: [
    {
      href: "/approvals",
      label: "审批待办",
      description: "处理学生提交的领用申请",
      permissions: ["approval:read"],
    },
    {
      href: "/requisitions/new",
      label: "提交申请",
      description: "教师本人也可发起领用申请",
      permissions: ["requisition:create"],
    },
    {
      href: "/usage",
      label: "使用记录",
      description: "查看学生近期使用登记",
      permissions: ["usage:read"],
    },
    {
      href: "/waste/new",
      label: "废液登记",
      description: "登记废液与废弃试剂",
      permissions: ["waste:create"],
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看库存、领用与废液统计",
      permissions: ["report:read"],
    },
  ],
  SAFETY_OFFICER: [
    {
      href: "/warnings",
      label: "预警页",
      description: "处置临期、过期与锁定批次",
      permissions: ["warning:read"],
    },
    {
      href: "/waste",
      label: "废液页",
      description: "推进废液暂存、移交与处置",
      permissions: ["waste:read"],
    },
    {
      href: "/batches/new",
      label: "批次入库",
      description: "登记新的化学品批次",
      permissions: ["batch:inbound"],
    },
    {
      href: "/approvals",
      label: "安全复核",
      description: "复核管制级与高危级申请",
      permissions: ["approval:read"],
    },
  ],
  ADMIN: [
    {
      href: "/admin/users",
      label: "用户管理",
      description: "管理账号、角色与启用状态",
      permissions: ["admin:user"],
    },
    {
      href: "/admin/permissions",
      label: "权限配置",
      description: "维护角色权限矩阵",
      permissions: ["admin:role"],
    },
    {
      href: "/admin/rules",
      label: "规则配置",
      description: "维护审批链与额度规则",
      permissions: ["admin:rule"],
    },
    {
      href: "/audit-logs",
      label: "审计日志",
      description: "查看全部关键操作留痕",
      permissions: ["audit:read"],
    },
    {
      href: "/reports",
      label: "统计报表",
      description: "查看平台运行统计",
      permissions: ["report:read"],
    },
  ],
};

function StatCard({
  href,
  label,
  value,
  description,
  icon: Icon,
  className,
}: {
  href: string;
  label: string;
  value: number;
  description: string;
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group rounded-xl border bg-background p-4 transition-colors hover:border-primary/40 hover:bg-muted/40",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon className="size-4 text-muted-foreground group-hover:text-primary" />
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </Link>
  );
}

function SectionCard({
  title,
  description,
  href,
  linkLabel = "查看全部",
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  href: string;
  linkLabel?: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Icon className="size-4" />
              {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            {linkLabel}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function WarningScanPanel({
  lastScan,
}: {
  lastScan: WarningScanSummary | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCw className="size-4" />
          预警扫描
        </CardTitle>
        <CardDescription>
          调用与预警页相同的同步服务，补齐当前级别预警、更新提示文案并锁定过期批次。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-sm">
          <p>
            最近扫描：
            {lastScan
              ? format(lastScan.at, "yyyy-MM-dd HH:mm")
              : "暂无扫描记录"}
          </p>
          <p className="text-xs text-muted-foreground">
            {lastScan
              ? `${lastScan.userName} · ${
                  lastScan.source === "cron"
                    ? "定时任务"
                    : lastScan.source === "seed"
                      ? "演示数据"
                      : "手动触发"
                } · 扫描 ${lastScan.result.scanned} 个批次，新增 ${
                  lastScan.result.created
                } 条，更新 ${lastScan.result.updated} 条，锁定 ${
                  lastScan.result.locked
                } 个批次`
              : "点击右侧按钮立即执行，或等待本地定时任务调用扫描接口。"}
          </p>
        </div>
        <form action={syncWarningsAction}>
          <input type="hidden" name="returnTo" value="dashboard" />
          <Button type="submit">
            <RefreshCw className="size-4" />
            立即扫描
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}

function RequisitionList({
  items,
  showApplicant = false,
  dateField = "updatedAt",
}: {
  items: DashboardRequisitionItem[];
  showApplicant?: boolean;
  dateField?: "updatedAt" | "createdAt";
}) {
  if (items.length === 0) {
    return <EmptyState text="暂无申请记录" />;
  }

  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/requisitions/${item.id}`}
            className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-primary"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">
                  {item.requisitionNo}
                </span>
                <Badge variant="outline">
                  {REQUISITION_STATUS_LABELS[item.status]}
                </Badge>
              </div>
              <p className="truncate text-sm font-medium">
                {item.chemicalName} · {item.batchNo}
              </p>
              <p className="text-xs text-muted-foreground">
                {showApplicant && item.applicantName
                  ? `申请人：${item.applicantName} · `
                  : ""}
                {item.quantity} {item.unit}
              </p>
            </div>
            <span className="text-xs text-muted-foreground">
              {format(item[dateField], "yyyy-MM-dd HH:mm")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function QuickLinks({
  links,
  permissions,
}: {
  links: QuickLink[];
  permissions: Set<string>;
}) {
  const visible = links.filter((link) =>
    link.permissions.some((permission) => permissions.has(permission)),
  );
  if (visible.length === 0) {
    return <EmptyState text="当前账号暂无更多可用入口" />;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {visible.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="group rounded-xl border bg-background p-4 transition-colors hover:border-primary/40 hover:bg-muted/40"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">{link.label}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {link.description}
              </p>
            </div>
            <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
          </div>
        </Link>
      ))}
    </div>
  );
}

function StudentDashboard({
  data,
  permissions,
}: {
  data: StudentDashboardData;
  permissions: Set<string>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          href="/requisitions?status=PENDING"
          label="待审批申请"
          value={data.counts.pendingApproval}
          description="等待教师或安全员审批"
          icon={ListChecks}
        />
        <StatCard
          href="/requisitions?status=APPROVED"
          label="待领用申请"
          value={data.counts.pendingIssue}
          description="审批通过，等待确认领用"
          icon={PackageCheck}
        />
        <StatCard
          href="/usage"
          label="待使用登记"
          value={data.counts.pendingUsage}
          description="已领用，等待登记实际用量"
          icon={FilePenLine}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="size-4" />
            我相关的预警提示
            <Badge variant="outline">{data.counts.relatedWarnings} 条</Badge>
          </CardTitle>
          <CardDescription>
            仅展示与本人领用批次相关的未解决预警；账号只读，不能确认或解决预警。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.warnings.length === 0 ? (
            <EmptyState text="目前没有与本人申请相关的未解决预警" />
          ) : (
            <ul className="space-y-3">
              {data.warnings.map((warning) => (
                <li
                  key={warning.id}
                  className="rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{warning.chemicalName}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {warning.batchNo}
                    </span>
                    <Badge variant="outline">
                      {WARNING_LEVEL_LABELS[warning.level]}
                    </Badge>
                    <Badge variant="secondary">
                      {ALERT_STATUS_LABELS[warning.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm">{warning.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    数量 {warning.availableQuantity} {warning.unit} · 有效期{" "}
                    {format(warning.expiryDate, "yyyy-MM-dd")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="我的待处理申请"
          description="待审批、待领用与待使用登记的申请"
          href="/requisitions"
          icon={ClipboardList}
        >
          <RequisitionList items={data.pendingRequisitions} />
        </SectionCard>
        <SectionCard
          title="我的最近申请"
          description="按提交时间展示最近 5 条申请"
          href="/requisitions"
          icon={FlaskConical}
        >
          <RequisitionList
            items={data.recentRequisitions}
            dateField="createdAt"
          />
        </SectionCard>
      </div>

      <SectionCard
        title="快捷入口"
        description="根据当前角色权限展示"
        href="/requisitions/new"
        linkLabel="申请领用"
        icon={ArrowRight}
      >
        <QuickLinks links={ROLE_QUICK_LINKS.STUDENT} permissions={permissions} />
      </SectionCard>
    </>
  );
}

function TeacherDashboard({
  data,
  permissions,
}: {
  data: TeacherDashboardData;
  permissions: Set<string>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          href="/approvals"
          label="待我审批"
          value={data.counts.pendingApprovals}
          description="当前角色可审批且状态匹配的申请"
          icon={ListChecks}
        />
        <StatCard
          href="/requisitions?mine=1"
          label="我提交的申请"
          value={data.counts.ownRequisitions}
          description="本人发起的全部领用申请"
          icon={ClipboardList}
        />
      </div>

      <SectionCard
        title="待我审批"
        description="只展示当前审批链待教师处理且不是本人提交的申请"
        href="/approvals"
        icon={ListChecks}
      >
        {data.todos.length === 0 ? (
          <EmptyState text="目前没有待您审批的申请" />
        ) : (
          <ul className="divide-y">
            {data.todos.map((todo) => (
              <li key={todo.id}>
                <Link
                  href={`/requisitions/${todo.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-primary"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {todo.requisitionNo}
                      </span>
                      <Badge variant="outline">
                        第 {todo.currentStep}/{todo.totalSteps} 步
                      </Badge>
                    </div>
                    <p className="text-sm font-medium">
                      {todo.chemicalName} · {todo.batchNo}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      申请人：{todo.applicantName} · {todo.quantity}{" "}
                      {todo.unit} · {todo.purpose}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {format(todo.createdAt, "yyyy-MM-dd HH:mm")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="我提交的申请"
          description="教师本人发起的最近 5 条申请"
          href="/requisitions?mine=1"
          icon={ClipboardList}
        >
          <RequisitionList
            items={data.ownRequisitions}
            dateField="createdAt"
          />
        </SectionCard>
        <SectionCard
          title="近期学生使用记录"
          description="最近 5 条学生使用登记记录"
          href="/usage"
          icon={FilePenLine}
        >
          {data.studentUsage.length === 0 ? (
            <EmptyState text="暂无学生使用记录" />
          ) : (
            <ul className="divide-y">
              {data.studentUsage.map((usage) => (
                <li
                  key={usage.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {usage.chemicalName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {usage.requisitionNo} · {usage.applicantName} · 使用{" "}
                      {usage.usedQuantity} {usage.unit} · 回库{" "}
                      {usage.returnedQuantity} {usage.unit}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {format(usage.usageDate, "yyyy-MM-dd")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="快捷入口"
        description="根据当前角色权限展示"
        href="/approvals"
        linkLabel="审批待办"
        icon={ArrowRight}
      >
        <QuickLinks links={ROLE_QUICK_LINKS.TEACHER} permissions={permissions} />
      </SectionCard>
    </>
  );
}

function SafetyDashboard({
  data,
  permissions,
}: {
  data: SafetyDashboardData;
  permissions: Set<string>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          href="/approvals"
          label="待复核审批"
          value={data.counts.pendingApprovals}
          description="待安全员复核的管制级/高危级申请"
          icon={ListChecks}
        />
        <StatCard
          href="/waste?status=PENDING"
          label="待处置废液"
          value={data.counts.pendingWaste}
          description="尚未完成处置的废液记录"
          icon={Recycle}
        />
        <StatCard
          href="/batches?status=EXPIRED_LOCKED"
          label="过期锁定批次"
          value={data.counts.expiredLockedBatches}
          description="已锁定、等待报废处置的批次"
          icon={Package}
        />
        <StatCard
          href="/warnings?status=OPEN"
          label="OPEN 预警"
          value={data.counts.openAlerts}
          description="尚未确认的 L1/L2/L3 预警"
          icon={Siren}
        />
      </div>

      <WarningScanPanel lastScan={data.lastWarningScan} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          href="/warnings?status=OPEN&level=L1"
          label="L1 临界预警"
          value={data.counts.l1Alerts}
          description="关注近期使用计划"
          icon={TriangleAlert}
        />
        <StatCard
          href="/warnings?status=OPEN&level=L2"
          label="L2 临近过期"
          value={data.counts.l2Alerts}
          description="尽快安排使用或处置"
          icon={TriangleAlert}
        />
        <StatCard
          href="/warnings?status=OPEN&level=L3"
          label="L3 过期锁定"
          value={data.counts.l3Alerts}
          description="需通过报废处置流程关闭"
          icon={ShieldAlert}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="待复核审批"
          description="当前仅展示待安全员复核的申请"
          href="/approvals"
          icon={ListChecks}
        >
          {data.todos.length === 0 ? (
            <EmptyState text="目前没有待复核的申请" />
          ) : (
            <ul className="divide-y">
              {data.todos.map((todo) => (
                <li key={todo.id}>
                  <Link
                    href={`/requisitions/${todo.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-primary"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs text-muted-foreground">
                        {todo.requisitionNo}
                      </p>
                      <p className="text-sm font-medium">
                        {todo.chemicalName} · {todo.batchNo}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        申请人：{todo.applicantName} · {todo.quantity}{" "}
                        {todo.unit} · 第 {todo.currentStep}/{todo.totalSteps}{" "}
                        步
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {format(todo.createdAt, "yyyy-MM-dd HH:mm")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="待处置废液"
          description="尚未完成处置的废液记录"
          href="/waste?status=PENDING"
          icon={Recycle}
        >
          {data.pendingWaste.length === 0 ? (
            <EmptyState text="当前没有待处置废液" />
          ) : (
            <ul className="divide-y">
              {data.pendingWaste.map((waste) => (
                <li key={waste.id}>
                  <Link
                    href={`/waste/${waste.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-primary"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs text-muted-foreground">
                        {waste.wasteNo}
                      </p>
                      <p className="text-sm font-medium">
                        {waste.chemicalName} · {waste.category}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {waste.quantity} {waste.unit}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {WASTE_STATUS_LABELS[waste.status]}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="过期锁定批次"
        description="已过期锁定、等待处置的批次"
        href="/batches?status=EXPIRED_LOCKED"
        icon={Package}
      >
        {data.expiredBatches.length === 0 ? (
          <EmptyState text="当前没有过期锁定批次" />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.expiredBatches.map((batch) => (
              <li key={batch.id}>
                <Link
                  href={`/batches/${batch.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/40"
                >
                  <div>
                    <p className="text-sm font-medium">{batch.chemicalName}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {batch.batchNo}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <p>
                      有效期 {format(batch.expiryDate, "yyyy-MM-dd")}
                    </p>
                    <p>
                      可用 {batch.availableQuantity} {batch.unit}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="快捷入口"
        description="根据当前角色权限展示"
        href="/warnings"
        linkLabel="预警页"
        icon={ArrowRight}
      >
        <QuickLinks
          links={ROLE_QUICK_LINKS.SAFETY_OFFICER}
          permissions={permissions}
        />
      </SectionCard>
    </>
  );
}

function AdminDashboard({
  data,
  permissions,
}: {
  data: AdminDashboardData;
  permissions: Set<string>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          href="/admin/users"
          label="用户数"
          value={data.counts.users}
          description="平台全部账号"
          icon={Users}
        />
        <StatCard
          href="/chemicals"
          label="化学品数"
          value={data.counts.chemicals}
          description="化学品目录条目"
          icon={FlaskConical}
        />
        <StatCard
          href="/batches?status=IN_STOCK"
          label="在库批次数"
          value={data.counts.inStockBatches}
          description="状态为在库的批次"
          icon={Package}
        />
        <StatCard
          href="/warnings?status=OPEN"
          label="OPEN 预警数"
          value={data.counts.openAlerts}
          description="尚未确认的预警"
          icon={Siren}
        />
        <StatCard
          href={`/audit-logs?from=${format(new Date(), "yyyy-MM-dd")}&to=${format(new Date(), "yyyy-MM-dd")}`}
          label="今日操作数"
          value={data.counts.todayOperations}
          description="今日写入的审计日志"
          icon={Clock}
        />
      </div>

      <WarningScanPanel lastScan={data.lastWarningScan} />

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="最近审计日志"
          description="最近 5 条关键操作留痕"
          href="/audit-logs"
          icon={ScrollText}
        >
          {data.recentAuditLogs.length === 0 ? (
            <EmptyState text="暂无审计日志" />
          ) : (
            <ul className="divide-y">
              {data.recentAuditLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{log.action}</p>
                    <p className="text-xs text-muted-foreground">
                      {log.module} · {log.userName}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {format(log.createdAt, "yyyy-MM-dd HH:mm")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="快捷入口"
          description="后台配置与审计、报表入口"
          href="/admin"
          icon={Settings}
        >
          <QuickLinks links={ROLE_QUICK_LINKS.ADMIN} permissions={permissions} />
        </SectionCard>
      </div>
    </>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    message?: string;
    error?: string;
    scanned?: string;
    created?: string;
    updated?: string;
    locked?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const flash = getWarningSyncFlash(params);
  const [data, permissionCodes] = await Promise.all([
    getDashboardData(user),
    getUserPermissionCodes(user.role),
  ]);
  const permissions = new Set(permissionCodes);

  const descriptionByRole: Record<Role, string> = {
    [Role.STUDENT]: "查看我的申请、领用、使用登记与相关预警。",
    [Role.TEACHER]: "处理待我审批的申请，关注我提交的申请与学生使用记录。",
    [Role.SAFETY_OFFICER]: "集中查看待复核申请、预警、废液与过期批次。",
    [Role.ADMIN]: "查看平台整体统计，进入后台配置、审计与报表。",
  };

  return (
    <div className="space-y-6">
      {flash ? (
        <ActionToast
          key={`${flash.tone}-${flash.text}`}
          tone={flash.tone}
          message={flash.text}
        />
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {ROLE_LABELS[user.role]}工作台
            </h1>
            <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            欢迎回来，{user.name}。{descriptionByRole[user.role]}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4" />
          <span>会话已通过服务端鉴权</span>
        </div>
      </div>

      {data.role === Role.STUDENT ? (
        <StudentDashboard data={data} permissions={permissions} />
      ) : null}
      {data.role === Role.TEACHER ? (
        <TeacherDashboard data={data} permissions={permissions} />
      ) : null}
      {data.role === Role.SAFETY_OFFICER ? (
        <SafetyDashboard data={data} permissions={permissions} />
      ) : null}
      {data.role === Role.ADMIN ? (
        <AdminDashboard data={data} permissions={permissions} />
      ) : null}
    </div>
  );
}
