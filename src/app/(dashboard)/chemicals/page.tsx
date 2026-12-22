import type { Metadata } from "next";
import { FlaskConical, Plus, Search } from "lucide-react";

import {
  createChemicalAction,
  toggleChemicalAction,
} from "@/actions/chemicals";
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
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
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

export const metadata: Metadata = {
  title: "化学品 | 实验室危险化学品管理平台",
};

function getFlash(
  message?: string,
  error?: string,
): { tone: "success" | "error"; text: string } | null {
  if (message === "created") {
    return { tone: "success", text: "化学品已新增" };
  }
  if (message === "toggled") {
    return { tone: "success", text: "化学品启停状态已更新" };
  }
  if (error) {
    return { tone: "error", text: error };
  }
  return null;
}

export default async function ChemicalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; message?: string; error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.CHEMICAL_READ);
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const flash = getFlash(params.message, params.error);
  const canManage = await hasPermission(user, PERMISSIONS.CHEMICAL_MANAGE);

  const chemicals = await prisma.chemical.findMany({
    where: q
      ? {
          OR: [
            { code: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
            { casNo: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
          ],
        }
      : {},
    orderBy: { code: "asc" },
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
      nearExpiryDays: true,
      criticalExpiryDays: true,
      safeStock: true,
      enabled: true,
      _count: { select: { batches: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">化学品</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          维护化学品基础信息、危化品等级、库存警戒线与批次级预警阈值。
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

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="size-4" />
              新增化学品
            </CardTitle>
            <CardDescription>
              编码、名称、分类、危化品等级与单位为必填项。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createChemicalAction} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="chem-code">编码</Label>
                  <Input id="chem-code" name="code" placeholder="C-XXXX" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-name">名称</Label>
                  <Input id="chem-name" name="name" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-cas">CAS 号</Label>
                  <Input id="chem-cas" name="casNo" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-category">分类</Label>
                  <Input id="chem-category" name="category" placeholder="如：有机溶剂" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-hazard">危化品等级</Label>
                  <select
                    id="chem-hazard"
                    name="hazardLevel"
                    defaultValue={HAZARD_LEVELS[0]}
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  >
                    {HAZARD_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {HAZARD_LEVEL_LABELS[level]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-unit">单位</Label>
                  <Input id="chem-unit" name="unit" placeholder="L / kg / g" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-spec">规格</Label>
                  <Input id="chem-spec" name="spec" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-storage">储存条件</Label>
                  <Input id="chem-storage" name="storageCondition" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-shelf">保质期（月）</Label>
                  <Input id="chem-shelf" name="shelfLifeMonths" type="number" min="1" step="1" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-near">临近过期天数（L1）</Label>
                  <Input id="chem-near" name="nearExpiryDays" type="number" min="0" step="1" defaultValue="30" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-critical">严重过期天数（L2）</Label>
                  <Input id="chem-critical" name="criticalExpiryDays" type="number" min="0" step="1" defaultValue="7" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chem-safe">安全库存</Label>
                  <Input id="chem-safe" name="safeStock" type="number" min="0" step="0.001" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chem-remark">备注</Label>
                <Textarea id="chem-remark" name="remark" rows={2} />
              </div>
              <div className="flex justify-end">
                <Button type="submit">新增化学品</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FlaskConical className="size-4" />
            化学品列表
          </CardTitle>
          <CardDescription>共 {chemicals.length} 种化学品。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="flex flex-wrap gap-2">
            <Input
              name="q"
              defaultValue={q}
              placeholder="搜索编码、名称、CAS 或分类"
              className="w-full sm:w-80"
            />
            <button type="submit" className={cn(buttonVariants({ size: "sm" }))}>
              <Search className="size-4" />
              搜索
            </button>
          </form>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>编码</TableHead>
                  <TableHead>名称</TableHead>
                  <TableHead>等级</TableHead>
                  <TableHead>分类 / 规格</TableHead>
                  <TableHead>预警阈值</TableHead>
                  <TableHead>安全库存</TableHead>
                  <TableHead>批次</TableHead>
                  <TableHead>状态</TableHead>
                  {canManage ? <TableHead>操作</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {chemicals.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 9 : 8}
                      className="py-8 text-center text-muted-foreground"
                    >
                      暂无化学品
                    </TableCell>
                  </TableRow>
                ) : (
                  chemicals.map((chemical) => (
                    <TableRow key={chemical.id}>
                      <TableCell className="font-mono text-xs">
                        {chemical.code}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{chemical.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {chemical.casNo ?? "-"} · {chemical.unit}
                        </div>
                      </TableCell>
                      <TableCell>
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
                      </TableCell>
                      <TableCell>
                        <div>{chemical.category}</div>
                        <div className="text-xs text-muted-foreground">
                          {chemical.spec ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        L1 {chemical.nearExpiryDays} 天 / L2{" "}
                        {chemical.criticalExpiryDays} 天
                      </TableCell>
                      <TableCell>
                        {chemical.safeStock
                          ? `${chemical.safeStock.toFixed(3)} ${chemical.unit}`
                          : "-"}
                      </TableCell>
                      <TableCell>{chemical._count.batches}</TableCell>
                      <TableCell>
                        <Badge variant={chemical.enabled ? "default" : "outline"}>
                          {chemical.enabled ? "启用" : "停用"}
                        </Badge>
                      </TableCell>
                      {canManage ? (
                        <TableCell>
                          <form action={toggleChemicalAction}>
                            <input
                              type="hidden"
                              name="chemicalId"
                              value={chemical.id}
                            />
                            <Button
                              type="submit"
                              size="sm"
                              variant="outline"
                            >
                              {chemical.enabled ? "停用" : "启用"}
                            </Button>
                          </form>
                        </TableCell>
                      ) : null}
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
