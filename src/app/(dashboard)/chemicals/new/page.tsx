import type { Metadata } from "next";

import { createChemicalAction } from "@/actions/chemicals";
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
import { PERMISSIONS } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "新增化学品 | 实验室危险化学品管理平台",
};

export default async function NewChemicalPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const params = await searchParams;

  return (
    <div className="space-y-6">
      {params.error ? (
        <ActionToast
          key={params.error}
          tone="error"
          message={params.error}
        />
      ) : null}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">新增化学品</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          维护编码、名称、CAS、类别、危险等级、单位与批次预警阈值。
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
          <ChemicalForm action={createChemicalAction} />
        </CardContent>
      </Card>
    </div>
  );
}
