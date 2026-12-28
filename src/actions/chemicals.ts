"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { BatchStatus } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { chemicalFormSchema } from "@/lib/validators/chemical";

const idSchema = z.string().min(1);

function appendParam(path: string, key: string, value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

function returnPath(formData: FormData, fallback: string): string {
  const value = formData.get("returnTo");
  if (
    typeof value === "string" &&
    (value === "/chemicals" ||
      value.startsWith("/chemicals/") ||
      value.startsWith("/chemicals?"))
  ) {
    return value;
  }
  return fallback;
}

function parseChemicalForm(formData: FormData) {
  return chemicalFormSchema.safeParse(Object.fromEntries(formData));
}

export async function createChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const parsed = parseChemicalForm(formData);
  if (!parsed.success) {
    redirect(
      appendParam(
        "/chemicals/new",
        "error",
        parsed.error.issues[0]?.message ?? "请求参数无效",
      ),
    );
  }
  const data = parsed.data;

  const existing = await prisma.chemical.findUnique({
    where: { code: data.code },
    select: { id: true },
  });
  if (existing) {
    redirect(appendParam("/chemicals/new", "error", "化学品编码已存在"));
  }

  const ip = await getAuditIp();
  const chemical = await prisma.$transaction(async (tx) => {
    const created = await tx.chemical.create({
      data: {
        code: data.code,
        name: data.name,
        casNo: data.casNo,
        category: data.category,
        hazardLevel: data.hazardLevel,
        unit: data.unit,
        spec: data.spec,
        storageCondition: data.storageCondition,
        shelfLifeMonths: data.shelfLifeMonths ?? null,
        nearExpiryDays: data.nearExpiryDays,
        criticalExpiryDays: data.criticalExpiryDays,
        safeStock:
          data.safeStock === undefined
            ? null
            : data.safeStock.toFixed(3),
        remark: data.remark,
      },
      select: { id: true, code: true, name: true },
    });
    await writeAudit(tx, {
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      module: "Chemical",
      action: AUDIT_ACTIONS.CHEMICAL_CREATE,
      targetType: "Chemical",
      targetId: created.id,
      detail: {
        code: created.code,
        name: created.name,
        hazardLevel: data.hazardLevel,
        nearExpiryDays: data.nearExpiryDays,
        criticalExpiryDays: data.criticalExpiryDays,
      },
      ip,
    });
    return created;
  });

  revalidatePath("/chemicals");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(`/chemicals/${chemical.id}?message=created`);
}

export async function updateChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const id = idSchema.safeParse(formData.get("chemicalId"));
  if (!id.success) {
    redirect(appendParam("/chemicals", "error", "请求参数无效"));
  }
  const editPath = `/chemicals/${id.data}/edit`;

  const parsed = parseChemicalForm(formData);
  if (!parsed.success) {
    redirect(
      appendParam(
        editPath,
        "error",
        parsed.error.issues[0]?.message ?? "请求参数无效",
      ),
    );
  }
  const data = parsed.data;

  const existing = await prisma.chemical.findUnique({
    where: { id: id.data },
    select: { id: true, code: true },
  });
  if (!existing) {
    redirect(appendParam("/chemicals", "error", "化学品不存在"));
  }

  const duplicate = await prisma.chemical.findUnique({
    where: { code: data.code },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== existing.id) {
    redirect(appendParam(editPath, "error", "化学品编码已存在"));
  }

  const ip = await getAuditIp();
  await prisma.$transaction(async (tx) => {
    await tx.chemical.update({
      where: { id: existing.id },
      data: {
        code: data.code,
        name: data.name,
        casNo: data.casNo,
        category: data.category,
        hazardLevel: data.hazardLevel,
        unit: data.unit,
        spec: data.spec,
        storageCondition: data.storageCondition,
        shelfLifeMonths: data.shelfLifeMonths ?? null,
        nearExpiryDays: data.nearExpiryDays,
        criticalExpiryDays: data.criticalExpiryDays,
        safeStock:
          data.safeStock === undefined
            ? null
            : data.safeStock.toFixed(3),
        remark: data.remark,
      },
    });
    await writeAudit(tx, {
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      module: "Chemical",
      action: AUDIT_ACTIONS.CHEMICAL_UPDATE,
      targetType: "Chemical",
      targetId: existing.id,
      detail: {
        code: data.code,
        name: data.name,
        hazardLevel: data.hazardLevel,
        nearExpiryDays: data.nearExpiryDays,
        criticalExpiryDays: data.criticalExpiryDays,
      },
      ip,
    });
  });

  revalidatePath("/chemicals");
  revalidatePath(`/chemicals/${existing.id}`);
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  revalidatePath("/dashboard");
  redirect(`/chemicals/${existing.id}?message=updated`);
}

export async function toggleChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const id = idSchema.safeParse(formData.get("chemicalId"));
  if (!id.success) {
    redirect(appendParam("/chemicals", "error", "请求参数无效"));
  }

  const chemical = await prisma.chemical.findUnique({
    where: { id: id.data },
    select: { id: true, name: true, code: true, enabled: true },
  });
  if (!chemical) {
    redirect(appendParam("/chemicals", "error", "化学品不存在"));
  }
  const destination = returnPath(formData, `/chemicals/${chemical.id}`);
  const nextEnabled = !chemical.enabled;

  if (!nextEnabled) {
    const blockingBatches = await prisma.batch.count({
      where: {
        chemicalId: chemical.id,
        availableQuantity: { gt: 0 },
        status: {
          in: [BatchStatus.IN_STOCK, BatchStatus.EXPIRED_LOCKED],
        },
      },
    });
    if (blockingBatches > 0) {
      redirect(
        appendParam(
          destination,
          "error",
          `该化学品仍有 ${blockingBatches} 个可用/待处置批次，请先处置后再停用`,
        ),
      );
    }
  }

  const ip = await getAuditIp();
  await prisma.$transaction(async (tx) => {
    await tx.chemical.update({
      where: { id: chemical.id },
      data: { enabled: nextEnabled },
    });
    await writeAudit(tx, {
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      module: "Chemical",
      action: nextEnabled
        ? AUDIT_ACTIONS.CHEMICAL_ENABLE
        : AUDIT_ACTIONS.CHEMICAL_DISABLE,
      targetType: "Chemical",
      targetId: chemical.id,
      detail: {
        code: chemical.code,
        name: chemical.name,
        enabled: nextEnabled,
      },
      ip,
    });
  });

  revalidatePath("/chemicals");
  revalidatePath(`/chemicals/${chemical.id}`);
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  revalidatePath("/dashboard");
  redirect(
    appendParam(destination, "message", nextEnabled ? "enabled" : "disabled"),
  );
}
