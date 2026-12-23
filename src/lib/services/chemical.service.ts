import type { HazardLevel } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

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
