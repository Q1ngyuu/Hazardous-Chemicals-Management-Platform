import {
  BatchStatus,
  type HazardLevel,
  type Role,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";
import type { ChemicalFormData } from "@/lib/validators/chemical";

export type ChemicalOption = {
  id: string;
  code: string;
  name: string;
  unit: string;
  hazardLevel: HazardLevel;
  nearExpiryDays: number;
  criticalExpiryDays: number;
};

export type ChemicalForEdit = {
  id: string;
  code: string;
  name: string;
  casNo: string | null;
  category: string;
  hazardLevel: HazardLevel;
  unit: string;
  spec: string | null;
  storageCondition: string | null;
  shelfLifeMonths: number | null;
  nearExpiryDays: number;
  criticalExpiryDays: number;
  safeStock: string | null;
  remark: string | null;
};

export async function getEnabledChemicalOptions(): Promise<ChemicalOption[]> {
  const chemicals = await prisma.chemical.findMany({
    where: { enabled: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      unit: true,
      hazardLevel: true,
      nearExpiryDays: true,
      criticalExpiryDays: true,
    },
  });

  return chemicals.map((chemical) => ({
    id: chemical.id,
    code: chemical.code,
    name: chemical.name,
    unit: chemical.unit,
    hazardLevel: chemical.hazardLevel,
    nearExpiryDays: chemical.nearExpiryDays,
    criticalExpiryDays: chemical.criticalExpiryDays,
  }));
}

export async function getChemicalForEdit(
  id: string,
): Promise<ChemicalForEdit | null> {
  const chemical = await prisma.chemical.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      casNo: true,
      category: true,
      hazardLevel: true,
      unit: true,
      spec: true,
      storageCondition: true,
      shelfLifeMonths: true,
      nearExpiryDays: true,
      criticalExpiryDays: true,
      safeStock: true,
      remark: true,
    },
  });
  if (!chemical) {
    return null;
  }

  return {
    ...chemical,
    safeStock: chemical.safeStock?.toFixed(3) ?? null,
  };
}

export type ChemicalActor = {
  id: string;
  name: string;
  role: Role;
};

async function requireChemicalManager(actor: ChemicalActor): Promise<void> {
  if (!(await hasPermission(actor, PERMISSIONS.CHEMICAL_MANAGE))) {
    throw new BusinessError("当前账号没有化学品管理权限");
  }
}

function chemicalData(data: ChemicalFormData) {
  return {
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
      data.safeStock === undefined ? null : data.safeStock.toFixed(3),
    remark: data.remark,
  };
}

export async function createChemical(input: {
  actor: ChemicalActor;
  data: ChemicalFormData;
  ip: string;
}): Promise<{ id: string }> {
  await requireChemicalManager(input.actor);

  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.chemical.findUnique({
      where: { code: input.data.code },
      select: { id: true },
    });
    if (duplicate) {
      throw new BusinessError("化学品编码已存在");
    }

    const created = await tx.chemical.create({
      data: chemicalData(input.data),
      select: { id: true, code: true, name: true },
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Chemical",
      action: AUDIT_ACTIONS.CHEMICAL_CREATE,
      targetType: "Chemical",
      targetId: created.id,
      detail: {
        code: created.code,
        name: created.name,
        hazardLevel: input.data.hazardLevel,
        nearExpiryDays: input.data.nearExpiryDays,
        criticalExpiryDays: input.data.criticalExpiryDays,
      },
      ip: input.ip,
    });
    return { id: created.id };
  });
}

export async function updateChemical(input: {
  actor: ChemicalActor;
  chemicalId: string;
  data: ChemicalFormData;
  ip: string;
}): Promise<{ id: string }> {
  await requireChemicalManager(input.actor);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.chemical.findUnique({
      where: { id: input.chemicalId },
      select: { id: true },
    });
    if (!existing) {
      throw new BusinessError("化学品不存在");
    }

    const duplicate = await tx.chemical.findUnique({
      where: { code: input.data.code },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== existing.id) {
      throw new BusinessError("化学品编码已存在");
    }

    await tx.chemical.update({
      where: { id: existing.id },
      data: chemicalData(input.data),
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Chemical",
      action: AUDIT_ACTIONS.CHEMICAL_UPDATE,
      targetType: "Chemical",
      targetId: existing.id,
      detail: {
        code: input.data.code,
        name: input.data.name,
        hazardLevel: input.data.hazardLevel,
        nearExpiryDays: input.data.nearExpiryDays,
        criticalExpiryDays: input.data.criticalExpiryDays,
      },
      ip: input.ip,
    });
    return { id: existing.id };
  });
}

export async function toggleChemical(input: {
  actor: ChemicalActor;
  chemicalId: string;
  ip: string;
}): Promise<{ id: string; enabled: boolean }> {
  await requireChemicalManager(input.actor);

  return prisma.$transaction(async (tx) => {
    const chemical = await tx.chemical.findUnique({
      where: { id: input.chemicalId },
      select: { id: true, name: true, code: true, enabled: true },
    });
    if (!chemical) {
      throw new BusinessError("化学品不存在");
    }
    const nextEnabled = !chemical.enabled;

    if (!nextEnabled) {
      const blockingBatches = await tx.batch.count({
        where: {
          chemicalId: chemical.id,
          availableQuantity: { gt: 0 },
          status: {
            in: [BatchStatus.IN_STOCK, BatchStatus.EXPIRED_LOCKED],
          },
        },
      });
      if (blockingBatches > 0) {
        throw new BusinessError(
          `该化学品仍有 ${blockingBatches} 个可用/待处置批次，请先处置后再停用`,
        );
      }
    }

    await tx.chemical.update({
      where: { id: chemical.id },
      data: { enabled: nextEnabled },
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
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
      ip: input.ip,
    });
    return { id: chemical.id, enabled: nextEnabled };
  });
}
