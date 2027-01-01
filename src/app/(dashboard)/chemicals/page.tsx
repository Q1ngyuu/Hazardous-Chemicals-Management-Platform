import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical, Plus, Search } from "lucide-react";

import { toggleChemicalAction } from "@/actions/chemicals";
import { ActionToast } from "@/components/shared/action-toast";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { HazardLevelBadge } from "@/components/shared/status-badges";
import {
  Pagination,
  TableEmpty,
} from "@/components/shared/table-states";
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
  HazardLevel,
  type Prisma,
} from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  HAZARD_LEVEL_LABELS,
  HAZARD_LEVELS,
} from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { cn } from "@/lib/utils";
import {
  filterTextParamSchema,
  pageParamSchema,
  searchTextParamSchema,
} from "@/lib/validators/query";

export const metadata: Metadata = {
  title: "化学品目录 | 实验室危险化学品管理平台",
};

const PAGE_SIZE = 8;

type ListFilters = {
  q: string;
  category: string;
  hazardLevel: string;
  enabled: string;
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
  if (message === "toggled") {
    return { tone: "success", text: "化学品启停状态已更新" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

function parseHazardLevel(value: string | undefined): HazardLevel | null {
  return value && HAZARD_LEVELS.includes(value as HazardLevel)
    ? (value as HazardLevel)
    : null;
}

function buildHref(
  filters: ListFilters,
  page: number,
): string {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.category) query.set("category", filters.category);
  if (filters.hazardLevel) query.set("hazardLevel", filters.hazardLevel);
  if (filters.enabled) query.set("enabled", filters.enabled);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `/chemicals?${suffix}` : "/chemicals";
}

export default async function ChemicalsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    hazardLevel?: string;
    enabled?: string;
    page?: string;
    message?: string;
    error?: string;
  }>;
}) {
  const user = await requirePermission(PERMISSIONS.CHEMICAL_READ);
  const params = await searchParams;

  const filters: ListFilters = {
    q: searchTextParamSchema.parse(params.q) ?? "",
    category: filterTextParamSchema.parse(params.category) ?? "",
    hazardLevel: parseHazardLevel(params.hazardLevel) ?? "",
    enabled:
      params.enabled === "true" || params.enabled === "false"
        ? params.enabled
        : "",
  };
  const page = pageParamSchema.parse(params.page) ?? 1;

  const flash = getFlash(params.message, params.error);
  const canManage = await hasPermission(user, PERMISSIONS.CHEMICAL_MANAGE);

  const where: Prisma.ChemicalWhereInput = {};
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { code: { contains: filters.q, mode: "insensitive" } },
      { casNo: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  if (filters.category) {
    where.category = filters.category;
  }
  if (filters.hazardLevel) {
    where.hazardLevel = filters.hazardLevel as HazardLevel;
  }
  if (filters.enabled) {
    where.enabled = filters.enabled === "true";
  }

  const [total, chemicals, categories] = await Promise.all([
    prisma.chemical.count({ where }),
    prisma.chemical.findMany({
      where,
      orderBy: [{ code: "asc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        code: true,
        name: true,
        casNo: true,
        category: true,
        hazardLevel: true,
        unit: true,
        nearExpiryDays: true,
        criticalExpiryDays: true,
        enabled: true,
      },
    }),
    prisma.chemical.findMany({
      distinct: ["category"],
      orderBy: { category: "asc" },
      select: { category: true },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentHref = buildHref(filters, page);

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
          <h1 className="text-2xl font-semibold tracking-tight">化学品目录</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            按名称、编码或 CAS 搜索，按类别、危险等级与启用状态筛选；普通角色只读，管理员与安全员可维护。
          </p>
        </div>
        {canManage ? (
          <Link
            href="/chemicals/new"
            className={cn(buttonVariants({}))}
          >
            <Plus className="size-4" />
            新增化学品
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FlaskConical className="size-4" />
            化学品列表
          </CardTitle>
          <CardDescription>共 {total} 种化学品。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={filters.q}
                placeholder="搜索名称、编码或 CAS"
                className="pl-8"
              />
            </div>
            <select
              name="category"
              defaultValue={filters.category}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">全部类别</option>
              {categories.map((item) => (
                <option key={item.category} value={item.category}>
                  {item.category}
                </option>
              ))}
            </select>
            <select
              name="hazardLevel"
              defaultValue={filters.hazardLevel}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">全部危险等级</option>
              {HAZARD_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {HAZARD_LEVEL_LABELS[level]}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                name="enabled"
                defaultValue={filters.enabled}
                className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              >
                <option value="">全部状态</option>
                <option value="true">启用</option>
                <option value="false">停用</option>
              </select>
              <FormSubmitButton size="sm" pendingText="筛选中...">
                筛选
              </FormSubmitButton>
              <Link
                href="/chemicals"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                重置
              </Link>
            </div>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称 / 编码</TableHead>
                  <TableHead>CAS</TableHead>
                  <TableHead>类别</TableHead>
                  <TableHead>危险等级</TableHead>
                  <TableHead>单位</TableHead>
                  <TableHead>默认阈值</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chemicals.length === 0 ? (
                  <TableEmpty colSpan={8}>未找到符合条件的化学品</TableEmpty>
                ) : (
                  chemicals.map((chemical) => (
                    <TableRow key={chemical.id}>
                      <TableCell>
                        <Link
                          href={`/chemicals/${chemical.id}`}
                          className="font-medium hover:underline"
                        >
                          {chemical.name}
                        </Link>
                        <div className="font-mono text-xs text-muted-foreground">
                          {chemical.code}
                        </div>
                      </TableCell>
                      <TableCell>{chemical.casNo ?? "-"}</TableCell>
                      <TableCell>{chemical.category}</TableCell>
                      <TableCell>
                        <HazardLevelBadge level={chemical.hazardLevel} />
                      </TableCell>
                      <TableCell>{chemical.unit}</TableCell>
                      <TableCell className="text-xs">
                        L1 临期 {chemical.nearExpiryDays} 天 / L2 临近过期{" "}
                        {chemical.criticalExpiryDays} 天
                      </TableCell>
                      <TableCell>
                        <Badge variant={chemical.enabled ? "default" : "outline"}>
                          {chemical.enabled ? "启用" : "停用"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/chemicals/${chemical.id}`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                            )}
                          >
                            详情
                          </Link>
                          {canManage ? (
                            <>
                              <Link
                                href={`/chemicals/${chemical.id}/edit`}
                                className={cn(
                                  buttonVariants({ variant: "outline", size: "sm" }),
                                )}
                              >
                                编辑
                              </Link>
                              <form
                                id={`chemical-toggle-${chemical.id}`}
                                action={toggleChemicalAction}
                              >
                                <input
                                  type="hidden"
                                  name="chemicalId"
                                  value={chemical.id}
                                />
                                <input
                                  type="hidden"
                                  name="returnTo"
                                  value={currentHref}
                                />
                                <ConfirmActionButton
                                  formId={`chemical-toggle-${chemical.id}`}
                                  label={chemical.enabled ? "停用" : "启用"}
                                  title={
                                    chemical.enabled
                                      ? "确认停用该化学品？"
                                      : "确认启用该化学品？"
                                  }
                                  description={
                                    chemical.enabled
                                      ? "停用后该化学品不能再用于新申请，历史批次与记录将保留。"
                                      : "启用后该化学品会重新出现在可申请列表中。"
                                  }
                                  confirmLabel={
                                    chemical.enabled ? "确认停用" : "确认启用"
                                  }
                                  variant={
                                    chemical.enabled ? "outline" : "default"
                                  }
                                  confirmVariant={
                                    chemical.enabled ? "destructive" : "default"
                                  }
                                />
                              </form>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            buildHref={(nextPage) => buildHref(filters, nextPage)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
