import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Prisma } from "@/generated/prisma/client";
import {
  HAZARD_LEVEL_LABELS,
  HAZARD_LEVELS,
} from "@/lib/hazard-labels";
import { cn } from "@/lib/utils";

export type ChemicalFormValues = {
  id: string;
  code: string;
  name: string;
  casNo: string | null;
  category: string;
  hazardLevel: (typeof HAZARD_LEVELS)[number];
  unit: string;
  spec: string | null;
  storageCondition: string | null;
  shelfLifeMonths: number | null;
  nearExpiryDays: number;
  criticalExpiryDays: number;
  safeStock: Prisma.Decimal | null;
  remark: string | null;
};

export function ChemicalForm({
  action,
  chemical,
}: {
  action: (formData: FormData) => Promise<void> | void;
  chemical?: ChemicalFormValues;
}) {
  const editMode = Boolean(chemical);
  const safeStock = chemical?.safeStock?.toFixed(3) ?? "";

  return (
    <form action={action} className="space-y-5">
      {chemical ? (
        <input type="hidden" name="chemicalId" value={chemical.id} />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="chem-code">编码</Label>
          <Input
            id="chem-code"
            name="code"
            defaultValue={chemical?.code ?? ""}
            placeholder="如：C-ETHANOL"
            required
          />
          <p className="text-xs text-muted-foreground">
            编码全平台唯一，重复编码会被拒绝。
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-name">名称</Label>
          <Input
            id="chem-name"
            name="name"
            defaultValue={chemical?.name ?? ""}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-cas">CAS 号</Label>
          <Input
            id="chem-cas"
            name="casNo"
            defaultValue={chemical?.casNo ?? ""}
            placeholder="如：64-17-5"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-category">类别</Label>
          <Input
            id="chem-category"
            name="category"
            defaultValue={chemical?.category ?? ""}
            placeholder="如：有机溶剂"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="chem-hazard">危险等级</Label>
          <select
            id="chem-hazard"
            name="hazardLevel"
            defaultValue={chemical?.hazardLevel ?? HAZARD_LEVELS[0]}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
          <Input
            id="chem-unit"
            name="unit"
            defaultValue={chemical?.unit ?? ""}
            placeholder="L / kg / g"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-spec">规格</Label>
          <Input
            id="chem-spec"
            name="spec"
            defaultValue={chemical?.spec ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-storage">储存条件</Label>
          <Input
            id="chem-storage"
            name="storageCondition"
            defaultValue={chemical?.storageCondition ?? ""}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="chem-shelf">保质期（月）</Label>
          <Input
            id="chem-shelf"
            name="shelfLifeMonths"
            type="number"
            min="1"
            step="1"
            defaultValue={chemical?.shelfLifeMonths ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-near">临期阈值 nearExpiryDays（天）</Label>
          <Input
            id="chem-near"
            name="nearExpiryDays"
            type="number"
            min="0"
            step="1"
            defaultValue={chemical?.nearExpiryDays ?? 30}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-critical">
            临近过期阈值 criticalExpiryDays（天）
          </Label>
          <Input
            id="chem-critical"
            name="criticalExpiryDays"
            type="number"
            min="0"
            step="1"
            defaultValue={chemical?.criticalExpiryDays ?? 7}
            required
          />
          <p className="text-xs text-muted-foreground">
            criticalExpiryDays 必须小于 nearExpiryDays。
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="chem-safe">安全库存</Label>
          <Input
            id="chem-safe"
            name="safeStock"
            type="number"
            min="0"
            step="0.001"
            defaultValue={safeStock}
          />
          <p className="text-xs text-muted-foreground">
            低于安全库存时用于库存参考。
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="chem-remark">备注</Label>
        <Textarea
          id="chem-remark"
          name="remark"
          rows={2}
          defaultValue={chemical?.remark ?? ""}
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Link
          href={chemical ? `/chemicals/${chemical.id}` : "/chemicals"}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          取消
        </Link>
        <Button type="submit">
          {editMode ? "保存修改" : "新增化学品"}
        </Button>
      </div>
    </form>
  );
}
