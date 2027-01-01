"use client";

import { useState } from "react";

import { createWasteAction } from "@/actions/waste";
import { FormSubmitButton } from "@/components/shared/form-submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WASTE_CATEGORIES } from "@/lib/waste-labels";

export type WasteBatchOption = {
  id: string;
  batchNo: string;
  chemicalName: string;
  unit: string;
  statusLabel: string;
};

export type WasteUsageOption = {
  id: string;
  label: string;
  chemicalName: string;
  unit: string;
  batchId: string;
};

export function WasteCreateForm({
  batches,
  usageRecords,
  today,
}: {
  batches: WasteBatchOption[];
  usageRecords: WasteUsageOption[];
  today: string;
}) {
  const [usageRecordId, setUsageRecordId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [chemicalName, setChemicalName] = useState("");
  const [unit, setUnit] = useState("");
  const associated = Boolean(usageRecordId || batchId);

  function handleUsageChange(value: string) {
    setUsageRecordId(value);
    const usage = usageRecords.find((item) => item.id === value);
    if (usage) {
      setBatchId(usage.batchId);
      setChemicalName(usage.chemicalName);
      setUnit(usage.unit);
    }
  }

  function handleBatchChange(value: string) {
    setUsageRecordId("");
    setBatchId(value);
    const batch = batches.find((item) => item.id === value);
    if (batch) {
      setChemicalName(batch.chemicalName);
      setUnit(batch.unit);
    }
  }

  return (
    <form action={createWasteAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="waste-usage">关联自己的使用记录（可选）</Label>
          <select
            id="waste-usage"
            name="usageRecordId"
            value={usageRecordId}
            onChange={(event) => handleUsageChange(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">不关联使用记录</option>
            {usageRecords.map((usage) => (
              <option key={usage.id} value={usage.id}>
                {usage.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-batch">关联批次（可选）</Label>
          <select
            id="waste-batch"
            name="batchId"
            value={batchId}
            onChange={(event) => handleBatchChange(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">不关联批次</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.chemicalName} · {batch.batchNo}（{batch.statusLabel}）
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="waste-category">类别</Label>
          <select
            id="waste-category"
            name="category"
            defaultValue="废液"
            required
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            {WASTE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-name">化学品名称</Label>
          <Input
            id="waste-name"
            name="chemicalName"
            value={chemicalName}
            onChange={(event) => setChemicalName(event.target.value)}
            readOnly={associated}
            required
            placeholder="选择关联后自动带出"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-quantity">数量</Label>
          <Input
            id="waste-quantity"
            name="quantity"
            type="number"
            min="0.001"
            step="0.001"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-unit">单位</Label>
          <Input
            id="waste-unit"
            name="unit"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            readOnly={associated}
            required
            placeholder="L / kg / 个"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-container">容器</Label>
          <Input id="waste-container" name="container" placeholder="如：废液桶 5L" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-date">产生日期</Label>
          <Input
            id="waste-date"
            name="generationDate"
            type="date"
            defaultValue={today}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="waste-location">暂存位置</Label>
          <Input
            id="waste-location"
            name="storageLocation"
            placeholder="如：废液暂存柜 B-2"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="waste-remark">备注</Label>
        <Textarea id="waste-remark" name="remark" rows={2} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          选择使用记录或批次后会自动带出化学品名称与单位；登记后状态为“已产生”，由安全员或管理员推进暂存、移交与处置。
        </p>
        <FormSubmitButton pendingText="登记中...">
          登记废液
        </FormSubmitButton>
      </div>
    </form>
  );
}
