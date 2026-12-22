import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "审计日志 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 15;

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requirePermission(PERMISSIONS.AUDIT_READ);
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const requestedPage = Number(params.page ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const where = q
    ? {
        OR: [
          { userName: { contains: q, mode: "insensitive" as const } },
          { action: { contains: q, mode: "insensitive" as const } },
          { module: { contains: q, mode: "insensitive" as const } },
          { targetId: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [total, logs] = await Promise.all([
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
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (target: number) => {
    const query = new URLSearchParams();
    if (q) {
      query.set("q", q);
    }
    if (target > 1) {
      query.set("page", String(target));
    }
    const suffix = query.toString();
    return suffix ? `/audit-logs?${suffix}` : "/audit-logs";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">审计日志</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          查看关键写操作的操作人、时间、对象与变更详情。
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
          <form className="flex flex-wrap gap-2">
            <Input
              name="q"
              defaultValue={q}
              placeholder="搜索操作人、模块、动作或对象 ID"
              className="w-full sm:w-80"
            />
            <button
              type="submit"
              className={cn(buttonVariants({ size: "sm" }))}
            >
              <Search className="size-4" />
              搜索
            </button>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>操作人</TableHead>
                  <TableHead>模块</TableHead>
                  <TableHead>动作</TableHead>
                  <TableHead>对象</TableHead>
                  <TableHead>详情</TableHead>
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
                      <TableCell className="max-w-80">
                        {log.detail ? (
                          <code className="line-clamp-2 break-all text-xs text-muted-foreground">
                            {JSON.stringify(log.detail)}
                          </code>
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
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  上一页
                </Link>
              ) : null}
              {page < totalPages ? (
                <Link
                  href={pageHref(page + 1)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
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
