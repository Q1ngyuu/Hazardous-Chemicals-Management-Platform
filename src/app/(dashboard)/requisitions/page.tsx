import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { ClipboardList, Plus, Search } from "lucide-react";

import { ActionToast } from "@/components/shared/action-toast";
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
import {
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import { listRequisitionsForViewer } from "@/lib/services/requisition-query.service";
import { REQUISITION_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "领用申请 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 8;

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "领用申请已提交" };
  }
  if (message === "cancelled") {
    return { tone: "success", text: "领用申请已撤回" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function statusVariant(status: RequisitionStatus) {
  if (status === RequisitionStatus.REJECTED) return "destructive" as const;
  if (
    status === RequisitionStatus.APPROVED ||
    status === RequisitionStatus.ISSUED ||
    status === RequisitionStatus.USED
  ) {
    return "default" as const;
  }
  if (
    status === RequisitionStatus.CANCELLED ||
    status === RequisitionStatus.PENDING_TEACHER ||
    status === RequisitionStatus.PENDING_SAFETY
  ) {
    return "outline" as const;
  }
  return "secondary" as const;
}

function buildHref(
  filters: { q: string; status: string; mine: boolean },
  page: number,
): string {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.status) query.set("status", filters.status);
  if (filters.mine) query.set("mine", "1");
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/requisitions?${suffix}` : "/requisitions";
}

export default async function RequisitionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    mine?: string;
    page?: string;
    message?: string;
    error?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.REQUISITION_READ);
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const mine = params.mine === "1";
  const status: RequisitionStatus | "PENDING" | null =
    params.status === "PENDING"
      ? "PENDING"
      : params.status &&
          Object.values(RequisitionStatus).includes(
            params.status as RequisitionStatus,
          )
        ? (params.status as RequisitionStatus)
        : null;
  const requestedPage = Number(params.page ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const flash = getFlash(params.message, params.error);
  const canCreate = await hasPermission(user, PERMISSIONS.REQUISITION_CREATE);
  const filters = { q, status: status ?? "", mine };

  const result = await listRequisitionsForViewer({
    actor: user,
    q,
    status,
    mine,
    page,
    pageSize: PAGE_SIZE,
  });

  const visibilityDescription =
    user.role === Role.STUDENT
      ? "仅展示本人提交的领用申请。"
      : user.role === Role.TEACHER
        ? "展示本人申请及本人可作为审批人的申请。"
        : "展示全部领用申请。";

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
          <h1 className="text-2xl font-semibold tracking-tight">领用申请</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            查看领用申请、审批状态与进度；提交后按当前审批链流转。
          </p>
        </div>
        {canCreate ? (
          <Link
            href="/requisitions/new"
            className={cn(buttonVariants({}))}
          >
            <Plus className="size-4" />
            新建领用申请
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-4" />
            申请列表
          </CardTitle>
          <CardDescription>{visibilityDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={q}
                placeholder="申请单号、化学品、批次、用途或申请人"
                className="w-full pl-8 sm:w-80"
              />
            </div>
            <select
              name="status"
              defaultValue={status ?? ""}
              className="h-8 w-40 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">全部状态</option>
              <option value="PENDING">待审批（全部）</option>
              {Object.values(RequisitionStatus).map((item) => (
                <option key={item} value={item}>
                  {REQUISITION_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
            <label className="flex h-8 items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm text-muted-foreground">
              <input
                type="checkbox"
                name="mine"
                value="1"
                defaultChecked={mine}
                className="size-3.5"
              />
              仅看我提交的
            </label>
            <button
              type="submit"
              className={cn(buttonVariants({ size: "sm" }))}
            >
              筛选
            </button>
            <Link
              href="/requisitions"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              重置
            </Link>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  <TableHead>申请人</TableHead>
                  <TableHead>化学品 / 批次</TableHead>
                  <TableHead>数量</TableHead>
                  <TableHead>用途</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>审批进度</TableHead>
                  <TableHead>当前待审批</TableHead>
                  <TableHead>提交时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-10 text-center text-muted-foreground"
                    >
                      未找到符合条件的领用申请
                    </TableCell>
                  </TableRow>
                ) : (
                  result.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          href={`/requisitions/${item.id}`}
                          className="hover:underline"
                        >
                          {item.requisitionNo}
                        </Link>
                      </TableCell>
                      <TableCell>{item.applicantName}</TableCell>
                      <TableCell>
                        <div className="font-medium">{item.chemicalName}</div>
                        <div className="text-xs text-muted-foreground">
                          {item.chemicalCode} · {item.batchNo}
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.quantity} {item.unit}
                      </TableCell>
                      <TableCell className="max-w-56">
                        <p className="line-clamp-2 text-sm">{item.purpose}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(item.status)}>
                          {REQUISITION_STATUS_LABELS[item.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          审批进度 {item.progress}
                        </span>
                      </TableCell>
                      <TableCell>
                        {item.currentApproverRole
                          ? ROLE_LABELS[item.currentApproverRole]
                          : "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(item.createdAt, "yyyy-MM-dd HH:mm")}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              第 {result.page} / {result.totalPages} 页，共 {result.total} 条
            </span>
            <div className="flex gap-2">
              {result.page > 1 ? (
                <Link
                  href={buildHref(filters, result.page - 1)}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  上一页
                </Link>
              ) : null}
              {result.page < result.totalPages ? (
                <Link
                  href={buildHref(filters, result.page + 1)}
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
