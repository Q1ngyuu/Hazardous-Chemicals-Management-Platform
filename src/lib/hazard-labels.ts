import { HazardLevel } from "@/generated/prisma/client";

export const HAZARD_LEVELS = [
  HazardLevel.NORMAL,
  HazardLevel.CONTROLLED,
  HazardLevel.HIGH_RISK,
] as const;

export const HAZARD_LEVEL_LABELS: Record<HazardLevel, string> = {
  NORMAL: "普通级",
  CONTROLLED: "管制级",
  HIGH_RISK: "高危级",
};
