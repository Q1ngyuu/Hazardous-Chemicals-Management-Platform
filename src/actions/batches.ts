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

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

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

  const expiryDate = parseDateOnly(field(formData, "expiryDate"));
  if (!expiryDate) {
    redirect("/batches/new?error=有效期格式无效");
  }
  const productionRaw = field(formData, "productionDate");
  const productionDate = parseDateOnly(productionRaw);
  if (productionRaw && !productionDate) {
    redirect("/batches/new?error=生产日期格式无效");
  }

  let batch: { id: string };
  try {
    batch = await inboundBatch({
      actor,
      chemicalId: field(formData, "chemicalId"),
      batchNo: field(formData, "batchNo"),
      productionDate,
      expiryDate,
      initialQuantity: field(formData, "initialQuantity"),
      supplier: field(formData, "supplier") || null,
      storageLocation: field(formData, "storageLocation") || null,
      keeperId: field(formData, "keeperId") || actor.id,
      remark: field(formData, "remark") || null,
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
  const id = z.string().min(1).safeParse(formData.get("batchId"));
  if (!id.success) {
    redirect("/batches?error=请求参数无效");
  }

  try {
    await adjustBatchStock({
      actor,
      batchId: id.data,
      delta: field(formData, "delta"),
      reason: field(formData, "reason"),
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `/batches/${id.data}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/batches");
  revalidatePath(`/batches/${id.data}`);
  revalidatePath("/chemicals");
  revalidatePath("/dashboard");
  redirect(`/batches/${id.data}?message=adjusted`);
}
