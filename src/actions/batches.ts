"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission, requireRole } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import {
  adjustBatchStock,
  inboundBatch,
} from "@/lib/services/batch.service";
import { BusinessError } from "@/lib/services/business-error";

const text = z.string().trim().max(200).optional();
const inboundSchema = z.object({
  chemicalId: z.string().trim().min(1).max(100),
  batchNo: z.string().trim().min(1, "批次号不能为空").max(100),
  productionDate: z.string().trim().max(10).optional(),
  expiryDate: z.string().trim().min(1, "有效期不能为空").max(10),
  initialQuantity: z
    .string()
    .trim()
    .max(20)
    .regex(/^\d+(\.\d{1,3})?$/, "入库数量必须是最多三位小数的正数"),
  supplier: text,
  storageLocation: text,
  keeperId: z.string().trim().max(100).optional(),
  remark: z.string().trim().max(500).optional(),
});
const adjustSchema = z.object({
  batchId: z.string().trim().min(1).max(100),
  delta: z
    .string()
    .trim()
    .max(20)
    .regex(/^-?\d+(\.\d{1,3})?$/, "调整数量必须最多三位小数"),
  reason: z
    .string()
    .trim()
    .min(1, "请填写库存调整原因")
    .max(500, "库存调整原因不能超过 500 个字符"),
});

function parseDateOnly(value: string): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function errorMessage(error: unknown): string {
  return error instanceof BusinessError
    ? error.message
    : "操作失败，请稍后重试";
}

export async function createBatchInboundAction(
  formData: FormData,
): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.BATCH_INBOUND);
  const parsed = inboundSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/batches/new?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;

  const expiryDate = parseDateOnly(data.expiryDate);
  if (!expiryDate) {
    redirect("/batches/new?error=有效期格式无效");
  }
  const productionRaw = data.productionDate ?? "";
  const productionDate = parseDateOnly(productionRaw);
  if (productionRaw && !productionDate) {
    redirect("/batches/new?error=生产日期格式无效");
  }

  let batch: { id: string };
  try {
    batch = await inboundBatch({
      actor,
      chemicalId: data.chemicalId,
      batchNo: data.batchNo,
      productionDate,
      expiryDate,
      initialQuantity: data.initialQuantity,
      supplier: data.supplier || null,
      storageLocation: data.storageLocation || null,
      keeperId: data.keeperId || actor.id,
      remark: data.remark || null,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(`/batches/new?error=${encodeURIComponent(errorMessage(error))}`);
  }

  revalidatePath("/batches");
  revalidatePath(`/batches/${batch.id}`);
  revalidatePath("/warnings");
  revalidatePath("/chemicals");
  revalidatePath("/dashboard");
  redirect(`/batches/${batch.id}?message=created`);
}

export async function adjustBatchStockAction(
  formData: FormData,
): Promise<void> {
  const actor = await requireRole(Role.ADMIN);
  const parsed = adjustSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/batches?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;

  try {
    await adjustBatchStock({
      actor,
      batchId: data.batchId,
      delta: data.delta,
      reason: data.reason,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `/batches/${data.batchId}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/batches");
  revalidatePath(`/batches/${data.batchId}`);
  revalidatePath("/chemicals");
  revalidatePath("/dashboard");
  redirect(`/batches/${data.batchId}?message=adjusted`);
}
