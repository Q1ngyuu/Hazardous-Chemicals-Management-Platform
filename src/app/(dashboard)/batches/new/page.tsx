import type { Metadata } from "next";
import Link from "next/link";

import { BatchInboundForm } from "@/components/batches/batch-inbound-form";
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
import { getEnabledChemicalOptions } from "@/lib/services/chemical.service";
import { getKeeperOptions } from "@/lib/services/batch.service";

export const metadata: Metadata = {
  title: "批次入库 | 实验室危险化学品管理平台",
};

export default async function NewBatchPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requirePermission(PERMISSIONS.BATCH_INBOUND);
  const params = await searchParams;
  const [chemicals, keepers] = await Promise.all([
    getEnabledChemicalOptions(),
    getKeeperOptions(),
  ]);

  return (
    <div className="space-y-6">
      {params.error ? (
        <ActionToast key={params.error} tone="error" message={params.error} />
      ) : null}
      <div>
        <Link
          href="/batches"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← 返回批次库存
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">批次入库</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          入库会在同一事务内创建批次、写入入库流水并记录审计日志。
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>入库信息</CardTitle>
          <CardDescription>
            选择化学品后自动带出单位与预警阈值；批次号在同一化学品下唯一。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BatchInboundForm
            chemicals={chemicals}
            keepers={keepers}
            defaultKeeperId={user.id}
          />
        </CardContent>
      </Card>
    </div>
  );
}
