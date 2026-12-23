import { WarningLevel } from "@/generated/prisma/client";

export function getWarningLevel(
  remainingDays: number,
  nearExpiryDays: number,
  criticalExpiryDays: number,
): WarningLevel | null {
  if (remainingDays < 0) {
    return WarningLevel.L3;
  }
  if (remainingDays <= criticalExpiryDays) {
    return WarningLevel.L2;
  }
  if (remainingDays <= nearExpiryDays) {
    return WarningLevel.L1;
  }
  return null;
}
