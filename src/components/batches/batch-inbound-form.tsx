"use client";

import { useState } from "react";

import { createBatchInboundAction } from "@/actions/batches";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  ChemicalOption,
} from "@/lib/services/chemical.service";
import type { KeeperOption } from "@/lib/services/batch.service";
import { ROLE_LABELS } from "@/lib/role-labels";

export function BatchInboundForm({
  chemicals,
  keepers,
  defaultKeeperId,
}: {
  chemicals: ChemicalOption[];
  keepers: KeeperOption[];
  defaultKeeperId: string;
}) {
  const [chemicalId, setChemicalId] = useState(chemicals[0]?.id ?? "");
  const selected = chemicals.find((chemical) => chemical.id === chemicalId);

  if (chemicals.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        当前没有已启用的化学品，无法入库。
      </p>
    );
  }

  return (
    <form action={createBatchInboundAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5 xl:col-span-2">
          <Label htmlFor="inbound-chemical">化学品</Label>
          <select
            id="inbound-chemical"
            name="chemicalId"
            value={chemicalId}
            onChange={(event) => setChemicalId(event.target.value)}
            required
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            {chemicals.map((chemical) => (
              <option key={chemical.id} value={chemical.id}>
                {chemical.name}（{chemical.code}）
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>单位（自动带出）</Label>
          <div className="flex h-8 items-center rounded-lg border bg-muted/30 px-2.5 text-sm">
            {selected?.unit ?? "-"}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>预警阈值（自动带出）</Label>
          <div className="flex h-8 items-center rounded-lg border bg-muted/30 px-2.5 text-xs">
            {selected
              ? `L1 临期 ${selected.nearExpiryDays} 天 / L2 临近过期 ${selected.criticalExpiryDays} 天`
              : "-"}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="inbound-batch-no">批次号</Label>
          <Input
            id="inbound-batch-no"
            name="batchNo"
            placeholder="如：B-2026-01"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inbound-quantity">入库数量</Label>
          <Input
            id="inbound-quantity"
            name="initialQuantity"
            type="number"
            min="0.001"
            step="0.001"
            placeholder="0.000"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inbound-production">生产日期（可选）</Label>
          <Input
            id="inbound-production"
            name="productionDate"
            type="date"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inbound-expiry">有效期</Label>
          <Input id="inbound-expiry" name="expiryDate" type="date" required />
          <p className="text-xs text-muted-foreground">
            有效期必须晚于生产日期。
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="inbound-supplier">供应商</Label>
          <Input id="inbound-supplier" name="supplier" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inbound-location">库位</Label>
          <Input
            id="inbound-location"
            name="storageLocation"
            placeholder="如：危化品柜 A-01"
          />
        </div>
        <div className="space-y-1.5 xl:col-span-2">
          <Label htmlFor="inbound-keeper">保管人</Label>
          <select
            id="inbound-keeper"
            name="keeperId"
            defaultValue={defaultKeeperId}
            required
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            {keepers.map((keeper) => (
              <option key={keeper.id} value={keeper.id}>
                {keeper.name}（{keeper.username}） ·{" "}
                {ROLE_LABELS[keeper.role]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="inbound-remark">备注</Label>
        <Textarea id="inbound-remark" name="remark" rows={2} />
      </div>

      <div className="flex justify-end">
        <FormSubmitButton pendingText="入库中...">
          确认入库
        </FormSubmitButton>
      </div>
    </form>
  );
}
