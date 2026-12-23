import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updateChemicalAction } from "@/actions/chemicals";
import { ChemicalForm } from "@/components/chemicals/chemical-form";
import { ActionToast } from "@/components/shared/action-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "编辑化学品 | 实验室危险化学品管理平台",
};

export default async function EditChemicalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const { id } = await params;
  const query = await searchParams;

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
    },
  });
  if (!chemical) {
    notFound();
  }

  return (
    <div className="space-y-6">
      {query.error ? (
        <ActionToast key={query.error} tone="error" message={query.error} />
      ) : null}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">编辑化学品</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {chemical.name}（{chemical.code}）
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>化学品基础信息</CardTitle>
          <CardDescription>
            编码全平台唯一；临界过期阈值必须小于临期阈值。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChemicalForm action={updateChemicalAction} chemical={chemical} />
        </CardContent>
      </Card>
    </div>
  );
}
