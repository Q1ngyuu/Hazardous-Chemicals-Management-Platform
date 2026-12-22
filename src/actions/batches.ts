"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { differenceInCalendarDays, isBefore, startOfDay } from "date-fns";
import { z } from "zod";

import {
  BatchStatus,
  InventoryTxType,
  WarningLevel,
} from "@/generated/prisma/client";
import { buildAuditData, getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";

const text = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => value || null);

const createSchema = z.object({
  chemicalId: z.string().min(1),
  batchNo: z.string().trim().min(1, "批次号不能为空").max(80),
  productionDate: z.string().optional(),
  expiryDate: z.string().min(1, "有效期不能为空"),
  inboundDate: z.string().optional(),
  initialQuantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/, "入库数量必须是最多三位小数的数字"),
  supplier: text,
  storageLocation: text,
  remark: text,
});

function parseOptionalDate(value: string | undefined, label: string): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T23:59:59`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label}格式无效`);
  }
  return date;
}

export async function createBatchInboundAction(
  formData: FormData,
): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.BATCH_INBOUND);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/batches?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;

  let expiryDate: Date;
  try {
    expiryDate =
      parseOptionalDate(data.expiryDate, "有效期") ?? new Date(NaN);
    if (Number.isNaN(expiryDate.getTime())) {
      throw new Error("有效期格式无效");
    }
  } catch (error) {
    redirect(
      `/batches?error=${encodeURIComponent(
        error instanceof Error ? error.message : "有效期格式无效",
      )}`,
    );
  }
  if (isBefore(expiryDate, startOfDay(new Date()))) {
    redirect("/batches?error=过期批次不能入库");
  }

  let productionDate: Date | null = null;
  let inboundDate = new Date();
  try {
    productionDate = parseOptionalDate(data.productionDate, "生产日期");
    inboundDate =
      parseOptionalDate(data.inboundDate, "入库日期") ?? new Date();
  } catch (error) {
    redirect(
      `/batches?error=${encodeURIComponent(
        error instanceof Error ? error.message : "日期格式无效",
      )}`,
    );
  }

  const initialQuantity = Number(data.initialQuantity);
  if (!Number.isFinite(initialQuantity) || initialQuantity <= 0) {
    redirect("/batches?error=入库数量必须大于 0");
  }

  const chemical = await prisma.chemical.findUnique({
    where: { id: data.chemicalId },
    select: {
      id: true,
      code: true,
      name: true,
      unit: true,
      enabled: true,
      nearExpiryDays: true,
      criticalExpiryDays: true,
    },
  });
  if (!chemical || !chemical.enabled) {
    redirect("/batches?error=化学品不存在或已停用");
  }

  const duplicate = await prisma.batch.findUnique({
    where: {
      chemicalId_batchNo: {
        chemicalId: chemical.id,
        batchNo: data.batchNo,
      },
    },
    select: { id: true },
  });
  if (duplicate) {
    redirect("/batches?error=该化学品下批次号已存在");
  }

  const remainingDays = differenceInCalendarDays(
    expiryDate,
    startOfDay(new Date()),
  );
  let warningLevel: WarningLevel | null = null;
  if (remainingDays <= chemical.criticalExpiryDays) {
    warningLevel = WarningLevel.L2;
  } else if (remainingDays <= chemical.nearExpiryDays) {
    warningLevel = WarningLevel.L1;
  }

  const quantity = initialQuantity.toFixed(3);
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    const batch = await tx.batch.create({
      data: {
        batchNo: data.batchNo,
        chemicalId: chemical.id,
        productionDate,
        expiryDate,
        inboundDate,
        initialQuantity: quantity,
        availableQuantity: quantity,
        unit: chemical.unit,
        supplier: data.supplier,
        storageLocation: data.storageLocation,
        keeperId: actor.id,
        status: BatchStatus.IN_STOCK,
        remark: data.remark,
      },
      select: { id: true, batchNo: true },
    });

    await tx.inventoryTransaction.create({
      data: {
        batchId: batch.id,
        type: InventoryTxType.INBOUND,
        quantity,
        balanceAfter: quantity,
        refType: "BATCH_INBOUND",
        refId: batch.id,
        operatorId: actor.id,
        remark: "批次入库",
      },
    });

    if (warningLevel) {
      await tx.alert.create({
        data: {
          batchId: batch.id,
          level: warningLevel,
          message:
            warningLevel === WarningLevel.L2
              ? `批次将在 ${Math.max(remainingDays, 0)} 天内过期，请尽快处理`
              : `批次将在 ${remainingDays} 天后过期，请关注使用计划`,
          detectedAt: new Date(),
        },
      });
    }

    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Batch",
          action: "批次入库",
          targetType: "Batch",
          targetId: batch.id,
          detail: {
            batchNo: batch.batchNo,
            chemical: chemical.name,
            quantity,
            unit: chemical.unit,
            expiryDate: expiryDate.toISOString(),
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/batches");
  revalidatePath("/warnings");
  revalidatePath("/chemicals");
  revalidatePath("/dashboard");
  redirect("/batches?message=inbound");
}
