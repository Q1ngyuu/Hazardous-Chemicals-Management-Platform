import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight, Search, UsersRound } from "lucide-react";

import {
  resetUserPasswordAction,
  toggleUserStatusAction,
} from "@/actions/admin-users";
import { UserCreateForm } from "@/components/admin/user-create-form";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  UserStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "用户管理 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 8;

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "用户已创建" };
  }
  if (message === "disabled") {
    return { tone: "success", text: "用户已停用，该账号将无法继续登录" };
  }
  if (message === "enabled") {
    return { tone: "success", text: "用户已启用" };
  }
  if (message === "password-reset") {
    return { tone: "success", text: "用户密码已重置" };
  }
  if (error === "self") {
    return { tone: "error", text: "不能停用当前登录账号" };
  }
  if (error === "password") {
    return { tone: "error", text: "新密码至少 6 位" };
  }
  if (error === "not-found") {
    return { tone: "error", text: "目标用户不存在" };
  }
  if (error === "invalid") {
    return { tone: "error", text: "请求参数无效" };
  }
  return null;
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    message?: string;
    error?: string;
  }>;
}) {
  const currentUser = await requirePermission(PERMISSIONS.ADMIN_USER);
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;

  const where: Prisma.UserWhereInput = q
    ? {
        OR: [
          { username: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { studentNo: { contains: q, mode: "insensitive" } },
          { department: { contains: q, mode: "insensitive" } },
          { lab: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};

  const total = await prisma.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (safePage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      username: true,
      name: true,
      studentNo: true,
      role: true,
      department: true,
      lab: true,
      status: true,
      createdAt: true,
    },
  });

  const flash = getFlash(params.message, params.error);

  function buildHref(pageNumber: number) {
    const search = new URLSearchParams();
    if (q) {
      search.set("q", q);
    }
    if (pageNumber > 1) {
      search.set("page", String(pageNumber));
    }
    const query = search.toString();
    return query ? `/admin/users?${query}` : "/admin/users";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">用户管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理平台账号、角色与启用状态。不能停用当前登录账号。
        </p>
      </div>

      {flash ? (
        <div
          role="alert"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            flash.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          {flash.text}
        </div>
      ) : null}

      <UserCreateForm />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UsersRound className="size-4" />
            用户列表
          </CardTitle>
          <CardDescription>
            支持按用户名、姓名、学号、院系或实验室搜索。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" action="/admin/users" className="flex flex-wrap gap-2">
            <div className="relative min-w-64 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={q}
                placeholder="搜索用户名、姓名、学号、院系或实验室"
                className="pl-8"
              />
            </div>
            <Button type="submit" variant="outline">
              搜索
            </Button>
            {q ? (
              <Link
                href="/admin/users"
                className={buttonVariants({ variant: "ghost" })}
              >
                清除
              </Link>
            ) : null}
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>用户</TableHead>
                  <TableHead>学号</TableHead>
                  <TableHead>角色</TableHead>
                  <TableHead>院系 / 实验室</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>创建时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      没有找到匹配的用户
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((user) => {
                    const isSelf = user.id === currentUser.id;
                    const active = user.status === UserStatus.ACTIVE;
                    const place = [user.department, user.lab]
                      .filter(Boolean)
                      .join(" / ");

                    return (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div className="font-medium">{user.name}</div>
                          <div className="text-xs text-muted-foreground">
                            @{user.username}
                          </div>
                        </TableCell>
                        <TableCell>{user.studentNo ?? "-"}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {ROLE_LABELS[user.role]}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-56 text-muted-foreground">
                          {place || "-"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={active ? "secondary" : "destructive"}>
                            {active ? "启用" : "停用"}
                          </Badge>
                          {isSelf ? (
                            <div className="mt-1 text-xs text-muted-foreground">
                              当前账号
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(user.createdAt, "yyyy-MM-dd")}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <form action={toggleUserStatusAction}>
                              <input
                                type="hidden"
                                name="userId"
                                value={user.id}
                              />
                              <Button
                                type="submit"
                                size="sm"
                                variant={active ? "destructive" : "outline"}
                                disabled={isSelf}
                                title={
                                  isSelf
                                    ? "不能停用当前登录账号"
                                    : active
                                      ? "停用该账号"
                                      : "启用该账号"
                                }
                              >
                                {active ? "停用" : "启用"}
                              </Button>
                            </form>

                            <details>
                              <summary className="cursor-pointer text-xs text-primary">
                                重置密码
                              </summary>
                              <form
                                action={resetUserPasswordAction}
                                className="mt-1.5 flex items-center gap-1.5"
                              >
                                <input
                                  type="hidden"
                                  name="userId"
                                  value={user.id}
                                />
                                <Input
                                  name="newPassword"
                                  type="password"
                                  minLength={6}
                                  maxLength={72}
                                  placeholder="新密码"
                                  className="h-7 w-28 text-xs"
                                  required
                                />
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="outline"
                                >
                                  确认
                                </Button>
                              </form>
                            </details>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-muted-foreground">
              共 {total} 条，第 {safePage} / {totalPages} 页
            </p>
            <div className="flex items-center gap-2">
              <Link
                href={buildHref(safePage - 1)}
                aria-disabled={safePage <= 1}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  safePage <= 1 && "pointer-events-none opacity-50",
                )}
              >
                <ChevronLeft />
                上一页
              </Link>
              <Link
                href={buildHref(safePage + 1)}
                aria-disabled={safePage >= totalPages}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  safePage >= totalPages && "pointer-events-none opacity-50",
                )}
              >
                下一页
                <ChevronRight />
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
