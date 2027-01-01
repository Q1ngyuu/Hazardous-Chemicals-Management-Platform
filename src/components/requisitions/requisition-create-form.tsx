"use client";

import { useState } from "react";
import { format } from "date-fns";

import { createRequisitionAction } from "@/actions/requisitions";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  CreateBatchOption,
  RequisitionCreateOptions,
} from "@/lib/services/requisition-query.service";

const HAZARD_LABELS: Record<string, string> = {
  NORMAL: "普通级",
  CONTROLLED: "管制级",
  HIGH_RISK: "高危级",
};

function warningLabel(level: CreateBatchOption["warningLevel"]): string {
  if (level === "L3") return "L3 过期锁定";
  if (level === "L2") return "L2 临近过期预警";
  if (level === "L1") return "L1 临期提示";
  return "无预警";
}

function warningVariant(level: CreateBatchOption["warningLevel"]) {
  if (level === "L3") return "destructive" as const;
  if (level === "L2") return "secondary" as const;
  return "outline" as const;
}

export function RequisitionCreateForm({
  options,
}: {
  options: RequisitionCreateOptions;
}) {
  const firstChemical =
    options.chemicals.find((chemical) => chemical.batches.length > 0) ??
    options.chemicals[0];
  const [chemicalId, setChemicalId] = useState(firstChemical?.id ?? "");
  const [batchId, setBatchId] = useState(
    firstChemical?.batches[0]?.id ?? "",
  );

  const chemical = options.chemicals.find(
    (item) => item.id === chemicalId,
  );
  const batch =
    chemical?.batches.find((item) => item.id === batchId) ?? null;
  const quota = chemical ? options.quotas[chemical.hazardLevel] : null;

  if (options.chemicals.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        当前没有已启用的化学品，无法提交领用申请。
      </p>
    );
  }

  return (
    <form action={createRequisitionAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5 xl:col-span-2">
          <Label htmlFor="requisition-chemical">化学品</Label>
          <select
            id="requisition-chemical"
            name="chemicalId"
            value={chemicalId}
            onChange={(event) => {
              const nextId = event.target.value;
              const next = options.chemicals.find(
                (item) => item.id === nextId,
              );
              setChemicalId(nextId);
              setBatchId(next?.batches[0]?.id ?? "");
            }}
            required
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            {options.chemicals.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}（{item.code}） ·{" "}
                {HAZARD_LABELS[item.hazardLevel] ?? item.hazardLevel}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 xl:col-span-2">
          <Label htmlFor="requisition-batch">可领用批次</Label>
          <select
            id="requisition-batch"
            name="batchId"
            value={batchId}
            onChange={(event) => setBatchId(event.target.value)}
            disabled={!chemical || chemical.batches.length === 0}
            required
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm disabled:opacity-50"
          >
            {chemical && chemical.batches.length > 0 ? (
              chemical.batches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.batchNo} · 可用 {item.availableQuantity}{" "}
                  {chemical.unit} · 有效期{" "}
                  {format(new Date(item.expiryDate), "yyyy-MM-dd")}
                </option>
              ))
            ) : (
              <option value="">暂无可用批次</option>
            )}
          </select>
        </div>
      </div>

      {chemical ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border bg-muted/20 p-4 text-sm">
            <div className="mb-2 font-medium">所选批次</div>
            {batch ? (
              <dl className="grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">当前库存</dt>
                  <dd className="mt-0.5">
                    {batch.availableQuantity} {chemical.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">有效期</dt>
                  <dd className="mt-0.5">
                    {format(new Date(batch.expiryDate), "yyyy-MM-dd")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">剩余天数</dt>
                  <dd className="mt-0.5">{batch.remainingDays} 天</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">预警级别</dt>
                  <dd className="mt-0.5">
                    <Badge variant={warningVariant(batch.warningLevel)}>
                      {warningLabel(batch.warningLevel)}
                    </Badge>
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">库位</dt>
                  <dd className="mt-0.5">
                    {batch.storageLocation ?? "-"}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-muted-foreground">
                该化学品暂无在库、未过期且可用量大于 0 的批次。
              </p>
            )}
          </div>

          <div className="rounded-lg border bg-muted/20 p-4 text-sm">
            <div className="mb-2 font-medium">
              本人本月额度（{HAZARD_LABELS[chemical.hazardLevel]}，单位{" "}
              {chemical.unit}）
            </div>
            {quota ? (
              <>
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">单次额度</dt>
                    <dd className="mt-0.5">
                      {quota.maxPerRequest} {chemical.unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      本月已用 / 月额度
                    </dt>
                    <dd className="mt-0.5">
                      {quota.usedThisMonth} / {quota.maxPerMonth}{" "}
                      {chemical.unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">本月剩余</dt>
                    <dd className="mt-0.5 font-medium">
                      {quota.remainingThisMonth} {chemical.unit}
                    </dd>
                  </div>
                </dl>
                {quota.isDefault ? (
                  <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    该危险等级未配置额度规则，当前按默认额度（单次{" "}
                    {quota.maxPerRequest} / 月度 {quota.maxPerMonth}）校验。
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="requisition-quantity">申请数量</Label>
          <Input
            id="requisition-quantity"
            name="quantity"
            type="number"
            min="0.001"
            step="0.001"
            placeholder="0.500"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="requisition-project">项目 / 课题组（可选）</Label>
          <Input
            id="requisition-project"
            name="projectName"
            placeholder="如：分析化学实验"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="requisition-return">预计归还日期</Label>
          <Input
            id="requisition-return"
            name="expectedReturnDate"
            type="date"
          />
        </div>
        <div className="space-y-1.5 md:col-span-2 xl:col-span-4">
          <Label htmlFor="requisition-purpose">领用用途</Label>
          <Textarea
            id="requisition-purpose"
            name="purpose"
            rows={2}
            placeholder="请说明具体用途"
            required
          />
        </div>
      </div>

      <div className="flex justify-end">
        <FormSubmitButton disabled={!batch} pendingText="提交中...">
          提交领用申请
        </FormSubmitButton>
      </div>
    </form>
  );
}
