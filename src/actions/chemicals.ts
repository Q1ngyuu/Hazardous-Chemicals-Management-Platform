"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { HazardLevel } from "@/generated/prisma/client";
import { buildAuditData, getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => value || null);

const optionalInt = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : Number(value),
  z.number().int().min(0).max(10000).optional(),
);

const optionalDecimal = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : Number(value),
  z.number().min(0).max(999_999_999.999).optional(),
);

const createSchema = z.object({
  code: z.string().trim().min(1, "化学品编码不能为空").max(50),
  name: z.string().trim().min(1, "化学品名称不能为空").max(100),
  casNo: optionalText,
  category: z.string().trim().min(1, "分类不能为空").max(100),
  hazardLevel: z.enum([
    HazardLevel.NORMAL,
    HazardLevel.CONTROLLED,
    HazardLevel.HIGH_RISK,
  ]),
  unit: z.string().trim().min(1, "单位不能为空").max(20),
  spec: optionalText,
  storageCondition: optionalText,
  shelfLifeMonths: optionalInt,
  nearExpiryDays: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === ""
        ? 30
        : Number(value),
    z.number().int().min(0).max(3650),
  ),
  criticalExpiryDays: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === ""
        ? 7
        : Number(value),
    z.number().int().min(0).max(3650),
  ),
  safeStock: optionalDecimal,
  remark: optionalText,
});

export async function createChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/chemicals?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;
  if (data.nearExpiryDays < data.criticalExpiryDays) {
    redirect("/chemicals?error=临近过期天数不能小于严重过期天数");
  }

  const existing = await prisma.chemical.findUnique({
    where: { code: data.code },
    select: { id: true },
  });
  if (existing) {
    redirect("/chemicals?error=化学品编码已存在");
  }

  const ip = await getAuditIp();
  await prisma.$transaction(async (tx) => {
    const chemical = await tx.chemical.create({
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
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Chemical",
          action: "新增化学品",
          targetType: "Chemical",
          targetId: chemical.id,
          detail: {
            code: chemical.code,
            name: chemical.name,
            hazardLevel: data.hazardLevel,
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/chemicals");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect("/chemicals?message=created");
}

export async function toggleChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const id = z.string().min(1).safeParse(formData.get("chemicalId"));
  if (!id.success) {
    redirect("/chemicals?error=请求参数无效");
  }

  const chemical = await prisma.chemical.findUnique({
    where: { id: id.data },
    select: { id: true, name: true, code: true, enabled: true },
  });
  if (!chemical) {
    redirect("/chemicals?error=化学品不存在");
  }

  const ip = await getAuditIp();
  await prisma.$transaction(async (tx) => {
    await tx.chemical.update({
      where: { id: chemical.id },
      data: { enabled: !chemical.enabled },
    });
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Chemical",
          action: chemical.enabled ? "停用化学品" : "启用化学品",
          targetType: "Chemical",
          targetId: chemical.id,
          detail: {
            code: chemical.code,
            name: chemical.name,
            enabled: !chemical.enabled,
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/chemicals");
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  redirect("/chemicals?message=toggled");
}
