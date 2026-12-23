import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  differenceInCalendarDays,
  format,
  startOfDay,
} from "date-fns";
import {
  ArrowLeft,
  Boxes,
  ClipboardList,
  FlaskConical,
  Pencil,
} from "lucide-react";

import { toggleChemicalAction } from "@/actions/chemicals";
import { ActionToast } from "@/components/shared/action-toast";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  WarningLevel,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVEL_LABELS,
} from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  BATCH_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
} from "@/lib/status-labels";
import { getWarningLevel } from "@/lib/warning-levels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "化学品详情 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "化学品已新增" };
  }
  if (message === "updated") {
    return { tone: "success", text: "化学品信息已更新" };
  }
  if (message === "disabled") {
    return { tone: "success", text: "化学品已停用" };
  }
  if (message === "enabled") {
    return { tone: "success", text: "化学品已启用" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function requisitionVariant(status: RequisitionStatus) {
  if (status === RequisitionStatus.REJECTED) {
    return "destructive" as const;
  }
  if (
    status === RequisitionStatus.APPROVED ||
    status === RequisitionStatus.ISSUED ||
    status === RequisitionStatus.USED
  ) {
    return "default" as const;
  }
  return "secondary" as const;
}

export default async function ChemicalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.CHEMICAL_READ);
  const { id } = await params;
  const query = await searchParams;
  const flash = getFlash(query.message, query.error);
  const canManage = await hasPermission(user, PERMISSIONS.CHEMICAL_MANAGE);

  const chemical = await prisma.chemical.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      casNo: true,
      category: true,
      hazardLevel: true,
      unit: true,
      spec: true,
      storageCondition: true,
      shelfLifeMonths: true,
      nearExpiryDays: true,
      criticalExpiryDays: true,
      safeStock: true,
      remark: true,
      enabled: true,
      createdAt: true,
      batches: {
        orderBy: { expiryDate: "asc" },
        select: {
          id: true,
          batchNo: true,
          expiryDate: true,
          availableQuantity: true,
          initialQuantity: true,
          unit: true,
          status: true,
        },
      },
    },
  });
  if (!chemical) {
    notFound();
  }

  const [requisitionCount, requisitionTotal, recentRequisitions] =
    await Promise.all([
      prisma.requisition.count({ where: { chemicalId: chemical.id } }),
      prisma.requisition.aggregate({
        where: { chemicalId: chemical.id },
        _sum: { quantity: true },
      }),
      prisma.requisition.findMany({
        where: { chemicalId: chemical.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          requisitionNo: true,
          quantity: true,
          unit: true,
          status: true,
          createdAt: true,
          applicant: { select: { name: true } },
          batch: { select: { batchNo: true } },
        },
      }),
    ]);

  const totalAvailable = chemical.batches.reduce(
    (sum, batch) => sum + Number(batch.availableQuantity),
    0,
  );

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
        <div className="space-y-1">
          <Link
            href="/chemicals"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回化学品目录
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {chemical.name}
            </h1>
            <Badge
              variant={
                chemical.hazardLevel === "HIGH_RISK"
                  ? "destructive"
                  : chemical.hazardLevel === "CONTROLLED"
                    ? "secondary"
                    : "outline"
              }
            >
              {HAZARD_LEVEL_LABELS[chemical.hazardLevel]}
            </Badge>
            <Badge variant={chemical.enabled ? "default" : "outline"}>
              {chemical.enabled ? "启用" : "停用"}
            </Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {chemical.code}
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/chemicals/${chemical.id}/edit`}
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              <Pencil className="size-4" />
              编辑
            </Link>
            <form action={toggleChemicalAction}>
              <input type="hidden" name="chemicalId" value={chemical.id} />
              <input
                type="hidden"
                name="returnTo"
                value={`/chemicals/${chemical.id}`}
              />
              <Button
                type="submit"
                variant={chemical.enabled ? "outline" : "default"}
              >
                {chemical.enabled ? "停用" : "启用"}
              </Button>
            </form>
          </div>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FlaskConical className="size-4" />
            基础信息
          </CardTitle>
          <CardDescription>
            编码、分类分级、单位、储存条件与批次预警阈值。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">CAS 号</dt>
              <dd className="mt-1 text-sm">{chemical.casNo ?? "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">类别</dt>
              <dd className="mt-1 text-sm">{chemical.category}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">规格</dt>
              <dd className="mt-1 text-sm">{chemical.spec ?? "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">单位</dt>
              <dd className="mt-1 text-sm">{chemical.unit}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">储存条件</dt>
              <dd className="mt-1 text-sm">
                {chemical.storageCondition ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">保质期</dt>
              <dd className="mt-1 text-sm">
                {chemical.shelfLifeMonths
                  ? `${chemical.shelfLifeMonths} 个月`
                  : "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                临期阈值 / 临近过期阈值
              </dt>
              <dd className="mt-1 text-sm">
                {chemical.nearExpiryDays} 天 / {chemical.criticalExpiryDays} 天
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">安全库存</dt>
              <dd className="mt-1 text-sm">
                {chemical.safeStock
                  ? `${chemical.safeStock.toFixed(3)} ${chemical.unit}`
                  : "-"}
              </dd>
            </div>
            <div className="sm:col-span-2 xl:col-span-4">
              <dt className="text-xs text-muted-foreground">备注</dt>
              <dd className="mt-1 text-sm">{chemical.remark ?? "-"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Boxes className="size-4" />
            批次列表
          </CardTitle>
          <CardDescription>
            共 {chemical.batches.length} 个批次，当前可用库存合计{" "}
            {totalAvailable.toFixed(3)} {chemical.unit}。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>批次号</TableHead>
                  <TableHead>数量</TableHead>
                  <TableHead>有效期</TableHead>
                  <TableHead>预警级别</TableHead>
                  <TableHead>状态</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chemical.batches.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无批次
                    </TableCell>
                  </TableRow>
                ) : (
                  chemical.batches.map((batch) => {
                    const remainingDays = differenceInCalendarDays(
                      batch.expiryDate,
                      startOfDay(new Date()),
                    );
                    const level = getWarningLevel(
                      remainingDays,
                      chemical.nearExpiryDays,
                      chemical.criticalExpiryDays,
                    );
                    return (
                      <TableRow key={batch.id}>
                        <TableCell className="font-mono text-xs">
                          {batch.batchNo}
                        </TableCell>
                        <TableCell>
                          {batch.availableQuantity.toFixed(3)} /{" "}
                          {batch.initialQuantity.toFixed(3)} {batch.unit}
                        </TableCell>
                        <TableCell>
                          {format(batch.expiryDate, "yyyy-MM-dd")}
                          <span
                            className={cn(
                              "ml-2 text-xs",
                              remainingDays < 0 && "text-destructive",
                            )}
                          >
                            {remainingDays < 0
                              ? `已过期 ${Math.abs(remainingDays)} 天`
                              : `剩 ${remainingDays} 天`}
                          </span>
                        </TableCell>
                        <TableCell>
                          {level ? (
                            <Badge
                              variant={
                                level === WarningLevel.L3
                                  ? "destructive"
                                  : level === WarningLevel.L2
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {level}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              -
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {BATCH_STATUS_LABELS[batch.status]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-4" />
            历史领用概览
          </CardTitle>
          <CardDescription>
            共 {requisitionCount} 条领用申请，累计领用数量{" "}
            {Number(requisitionTotal._sum.quantity ?? 0).toFixed(3)}{" "}
            {chemical.unit}。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>申请单号</TableHead>
                  <TableHead>申请人</TableHead>
                  <TableHead>批次号</TableHead>
                  <TableHead>数量</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>提交时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRequisitions.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无领用记录
                    </TableCell>
                  </TableRow>
                ) : (
                  recentRequisitions.map((requisition) => (
                    <TableRow key={requisition.id}>
                      <TableCell className="font-mono text-xs">
                        {requisition.requisitionNo}
                      </TableCell>
                      <TableCell>{requisition.applicant.name}</TableCell>
                      <TableCell>{requisition.batch.batchNo}</TableCell>
                      <TableCell>
                        {requisition.quantity.toFixed(3)}{" "}
                        {requisition.unit}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={requisitionVariant(requisition.status)}
                        >
                          {REQUISITION_STATUS_LABELS[requisition.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(requisition.createdAt, "yyyy-MM-dd HH:mm")}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
