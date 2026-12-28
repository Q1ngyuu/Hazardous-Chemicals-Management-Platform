import type { Metadata } from "next";
import Link from "next/link";
import {
  endOfDay,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";
import { ScrollText, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "审计日志 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 15;

function parseDateFilter(value?: string): Date | null {
  if (!value) {
    return null;
  }
  const date = parseISO(value);
  return isValid(date) ? date : null;
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    module?: string;
    action?: string;
    user?: string;
    page?: string;
  }>;
}) {
  await requirePermission(PERMISSIONS.AUDIT_READ);
  const params = await searchParams;
  const fromDate = parseDateFilter(params.from);
  const toDate = parseDateFilter(params.to);
  const moduleFilter = params.module?.trim() ?? "";
  const actionFilter = params.action?.trim() ?? "";
  const userFilter = params.user?.trim() ?? "";
  const requestedPage = Number(params.page ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const and: Prisma.AuditLogWhereInput[] = [];
  if (fromDate || toDate) {
    and.push({
      createdAt: {
        ...(fromDate ? { gte: startOfDay(fromDate) } : {}),
        ...(toDate ? { lte: endOfDay(toDate) } : {}),
      },
    });
  }
  if (moduleFilter) {
    and.push({ module: moduleFilter });
  }
  if (actionFilter) {
    and.push({ action: actionFilter });
  }
  if (userFilter) {
    and.push({
      userName: { contains: userFilter, mode: "insensitive" },
    });
  }
  const where: Prisma.AuditLogWhereInput =
    and.length > 0 ? { AND: and } : {};

  const [total, logs, moduleRows, actionRows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        userName: true,
        role: true,
        module: true,
        action: true,
        targetType: true,
        targetId: true,
        detail: true,
        ip: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      distinct: ["module"],
      orderBy: { module: "asc" },
      select: { module: true },
    }),
    prisma.auditLog.findMany({
      distinct: ["action"],
      orderBy: { action: "asc" },
      select: { action: true },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (target: number) => {
    const query = new URLSearchParams();
    if (params.from) query.set("from", params.from);
    if (params.to) query.set("to", params.to);
    if (moduleFilter) query.set("module", moduleFilter);
    if (actionFilter) query.set("action", actionFilter);
    if (userFilter) query.set("user", userFilter);
    if (target > 1) query.set("page", String(target));
    const suffix = query.toString();
    return suffix ? `/audit-logs?${suffix}` : "/audit-logs";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">审计日志</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          只读查看关键写操作的操作人、时间、模块、动作与完整详情；不提供修改或删除入口。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="size-4" />
            操作记录
          </CardTitle>
          <CardDescription>共 {total} 条记录。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-4 md:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="audit-from">时间从</Label>
              <Input
                id="audit-from"
                name="from"
                type="date"
                defaultValue={params.from ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-to">时间到</Label>
              <Input
                id="audit-to"
                name="to"
                type="date"
                defaultValue={params.to ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-module">模块</Label>
              <select
                id="audit-module"
                name="module"
                defaultValue={moduleFilter}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部模块</option>
                {moduleRows.map((row) => (
                  <option key={row.module} value={row.module}>
                    {row.module}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-action">操作</Label>
              <select
                id="audit-action"
                name="action"
                defaultValue={actionFilter}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部操作</option>
                {actionRows.map((row) => (
                  <option key={row.action} value={row.action}>
                    {row.action}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-user">操作人</Label>
              <Input
                id="audit-user"
                name="user"
                defaultValue={userFilter}
                placeholder="姓名关键词"
              />
            </div>
            <div className="flex items-end gap-2 md:col-span-5">
              <button
                type="submit"
                className={cn(buttonVariants({ size: "sm" }))}
              >
                <Search className="size-4" />
                筛选
              </button>
              <Link
                href="/audit-logs"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                )}
              >
                重置
              </Link>
            </div>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>操作人</TableHead>
                  <TableHead>模块</TableHead>
                  <TableHead>操作</TableHead>
                  <TableHead>对象</TableHead>
                  <TableHead>操作详情</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无审计日志
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {format(log.createdAt, "yyyy-MM-dd HH:mm:ss")}
                      </TableCell>
                      <TableCell>
                        <div>{log.userName}</div>
                        <div className="text-xs text-muted-foreground">
                          {ROLE_LABELS[log.role]}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{log.module}</Badge>
                      </TableCell>
                      <TableCell>{log.action}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.targetType ?? "-"}
                        {log.targetId ? ` / ${log.targetId}` : ""}
                      </TableCell>
                      <TableCell className="min-w-64">
                        {log.detail ? (
                          <details>
                            <summary className="cursor-pointer text-xs text-primary">
                              查看操作详情
                            </summary>
                            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 text-xs text-muted-foreground">
                              {JSON.stringify(log.detail, null, 2)}
                            </pre>
                          </details>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              第 {page} / {totalPages} 页
            </span>
            <div className="flex gap-2">
              {page > 1 ? (
                <Link
                  href={pageHref(page - 1)}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                  )}
                >
                  上一页
                </Link>
              ) : null}
              {page < totalPages ? (
                <Link
                  href={pageHref(page + 1)}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                  )}
                >
                  下一页
                </Link>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
