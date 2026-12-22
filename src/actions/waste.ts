"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { format } from "date-fns";
import { z } from "zod";

import { WasteStatus } from "@/generated/prisma/client";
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
  chemicalName: z.string().trim().min(1, "废液名称不能为空").max(100),
  category: z.string().trim().min(1, "废液类别不能为空").max(100),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/, "废液数量必须是最多三位小数的数字"),
  unit: z.string().trim().min(1, "单位不能为空").max(20),
  container: text,
  generationDate: z.string().min(1, "产生日期不能为空"),
  storageLocation: text,
  batchId: z.string().optional(),
  remark: text,
});

const handleSchema = z.object({ wasteId: z.string().min(1) });

export async function createWasteAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WASTE_CREATE);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/waste?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;
  const generationDate = new Date(`${data.generationDate}T12:00:00`);
  if (Number.isNaN(generationDate.getTime())) {
    redirect("/waste?error=产生日期格式无效");
  }
  const quantity = Number(data.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    redirect("/waste?error=废液数量必须大于 0");
  }

  if (data.batchId) {
    const batch = await prisma.batch.findUnique({
      where: { id: data.batchId },
      select: { id: true },
    });
    if (!batch) {
      redirect("/waste?error=关联批次不存在");
    }
  }

  const wasteNo = `WS-${format(new Date(), "yyyyMMddHHmmss")}-${randomUUID()
    .slice(0, 4)
    .toUpperCase()}`;
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    const waste = await tx.wasteRecord.create({
      data: {
        wasteNo,
        chemicalName: data.chemicalName,
        category: data.category,
        quantity: quantity.toFixed(3),
        unit: data.unit,
        container: data.container,
        generationDate,
        storageLocation: data.storageLocation,
        batchId: data.batchId || null,
        handlerId: actor.id,
        remark: data.remark,
        status: WasteStatus.GENERATED,
      },
      select: { id: true, wasteNo: true },
    });
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Waste",
          action: "废液登记",
          targetType: "WasteRecord",
          targetId: waste.id,
          detail: {
            wasteNo: waste.wasteNo,
            chemicalName: data.chemicalName,
            quantity: quantity.toFixed(3),
            unit: data.unit,
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/waste");
  revalidatePath("/dashboard");
  redirect("/waste?message=created");
}

export async function advanceWasteAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WASTE_MANAGE);
  const parsed = handleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect("/waste?error=请求参数无效");
  }

  const waste = await prisma.wasteRecord.findUnique({
    where: { id: parsed.data.wasteId },
    select: {
      id: true,
      wasteNo: true,
      status: true,
      storageLocation: true,
    },
  });
  if (!waste) {
    redirect("/waste?error=废液记录不存在");
  }

  const nextByCurrent: Partial<Record<WasteStatus, WasteStatus>> = {
    [WasteStatus.GENERATED]: WasteStatus.TEMP_STORED,
    [WasteStatus.TEMP_STORED]: WasteStatus.HANDED_OVER,
    [WasteStatus.HANDED_OVER]: WasteStatus.DISPOSED,
  };
  const nextStatus = nextByCurrent[waste.status];
  if (!nextStatus) {
    redirect("/waste?error=当前废液记录已处置完成");
  }

  const storageLocation =
    typeof formData.get("storageLocation") === "string"
      ? String(formData.get("storageLocation")).trim() || waste.storageLocation
      : waste.storageLocation;
  const disposalCompany =
    typeof formData.get("disposalCompany") === "string"
      ? String(formData.get("disposalCompany")).trim() || null
      : null;
  const disposalMethod =
    typeof formData.get("disposalMethod") === "string"
      ? String(formData.get("disposalMethod")).trim() || null
      : null;

  const now = new Date();
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await tx.wasteRecord.update({
      where: { id: waste.id },
      data: {
        status: nextStatus,
        handlerId: actor.id,
        ...(nextStatus === WasteStatus.TEMP_STORED
          ? { storageLocation }
          : {}),
        ...(nextStatus === WasteStatus.HANDED_OVER
          ? { handoverDate: now, disposalCompany }
          : {}),
        ...(nextStatus === WasteStatus.DISPOSED
          ? { disposedAt: now, disposalMethod }
          : {}),
      },
    });
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Waste",
          action:
            nextStatus === WasteStatus.TEMP_STORED
              ? "废液暂存"
              : nextStatus === WasteStatus.HANDED_OVER
                ? "废液移交"
                : "废液处置",
          targetType: "WasteRecord",
          targetId: waste.id,
          detail: {
            wasteNo: waste.wasteNo,
            previousStatus: waste.status,
            nextStatus,
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/waste");
  revalidatePath("/dashboard");
  redirect("/waste?message=advanced");
}
