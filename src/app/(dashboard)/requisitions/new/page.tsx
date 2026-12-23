import type { Metadata } from "next";
import Link from "next/link";

import { RequisitionCreateForm } from "@/components/requisitions/requisition-create-form";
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
import { getRequisitionCreateOptions } from "@/lib/services/requisition-query.service";

export const metadata: Metadata = {
  title: "新建领用申请 | 实验室危险化学品管理平台",
};

export default async function NewRequisitionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.REQUISITION_CREATE);
  const params = await searchParams;
  const options = await getRequisitionCreateOptions(user);

  return (
    <div className="space-y-6">
      {params.error ? (
        <ActionToast key={params.error} tone="error" message={params.error} />
      ) : null}
      <div>
        <Link
          href="/requisitions"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← 返回领用申请
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          新建领用申请
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          选择化学品与可领用批次，填写数量和用途；提交后按当前审批链进入审批。
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>领用信息</CardTitle>
          <CardDescription>
            仅展示在库、可用量大于 0 且未过期的批次；数量、库存与本月额度会在服务端事务内再次校验。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RequisitionCreateForm options={options} />
        </CardContent>
      </Card>
    </div>
  );
}
