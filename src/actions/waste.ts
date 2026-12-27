"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import { BusinessError } from "@/lib/services/business-error";
import {
  advanceWaste,
  createScrapWasteForBatch,
  createWaste,
} from "@/lib/services/waste.service";

const text = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => value || null);

const dateText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || null);

const createSchema = z.object({
  usageRecordId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
  chemicalName: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1, "废液类别不能为空").max(100),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/, "废液数量必须是最多三位小数的正数"),
  unit: z.string().trim().max(20).optional(),
  container: text,
  generationDate: z.string().trim().min(1, "产生日期不能为空"),
  storageLocation: text,
  remark: text,
});

const advanceSchema = z.object({
  wasteId: z.string().min(1),
  storageLocation: text,
  handoverDate: dateText,
  disposalCompany: text,
  receiver: text,
  disposalMethod: text,
  disposalDate: dateText,
});

const scrapSchema = z.object({
  batchId: z.string().min(1),
});

function errorMessage(error: unknown): string {
  return error instanceof BusinessError
    ? error.message
    : "操作失败，请稍后重试";
}

function parseDateText(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createWasteAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WASTE_CREATE);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/waste/new?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;
  const generationDate = parseDateText(data.generationDate);
  if (!generationDate) {
    redirect("/waste/new?error=产生日期格式无效");
  }

  let waste;
  try {
    waste = await createWaste({
      actor,
      usageRecordId: data.usageRecordId || null,
      batchId: data.batchId || null,
      chemicalName: data.chemicalName ?? "",
      category: data.category,
      quantity: data.quantity,
      unit: data.unit ?? "",
      container: data.container,
      generationDate,
      storageLocation: data.storageLocation,
      remark: data.remark,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(`/waste/new?error=${encodeURIComponent(errorMessage(error))}`);
  }

  revalidatePath("/waste");
  revalidatePath("/waste/new");
  revalidatePath("/dashboard");
  redirect(`/waste/${waste.id}?message=created`);
}

export async function advanceWasteAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WASTE_MANAGE);
  const parsed = advanceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect("/waste?error=请求参数无效");
  }
  const data = parsed.data;

  const handoverDate = parseDateText(data.handoverDate);
  const disposalDate = parseDateText(data.disposalDate);
  if (data.handoverDate && !handoverDate) {
    redirect(`/waste/${data.wasteId}?error=移交日期格式无效`);
  }
  if (data.disposalDate && !disposalDate) {
    redirect(`/waste/${data.wasteId}?error=处置日期格式无效`);
  }

  try {
    await advanceWaste({
      actor,
      wasteId: data.wasteId,
      storageLocation: data.storageLocation,
      handoverDate,
      disposalCompany: data.disposalCompany,
      receiver: data.receiver,
      disposalMethod: data.disposalMethod,
      disposalDate,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `/waste/${data.wasteId}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/waste");
  revalidatePath(`/waste/${data.wasteId}`);
  revalidatePath("/warnings");
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  revalidatePath("/dashboard");
  redirect(`/waste/${data.wasteId}?message=advanced`);
}

export async function createBatchScrapWasteAction(
  formData: FormData,
): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WASTE_MANAGE);
  const parsed = scrapSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect("/warnings?error=请求参数无效");
  }

  let waste;
  try {
    waste = await createScrapWasteForBatch({
      actor,
      batchId: parsed.data.batchId,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(`/warnings?error=${encodeURIComponent(errorMessage(error))}`);
  }

  revalidatePath("/waste");
  revalidatePath(`/waste/${waste.id}`);
  revalidatePath("/warnings");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(`/waste/${waste.id}?message=scrap-created`);
}
