import { endOfMonth, startOfMonth } from "date-fns";

import { HazardLevel } from "@/generated/prisma/client";

export const DEFAULT_QUOTA_BY_LEVEL: Record<
  HazardLevel,
  { maxPerRequest: number; maxPerMonth: number }
> = {
  NORMAL: { maxPerRequest: 1, maxPerMonth: 5 },
  CONTROLLED: { maxPerRequest: 0.5, maxPerMonth: 2 },
  HIGH_RISK: { maxPerRequest: 0.1, maxPerMonth: 0.5 },
};

export type QuotaRuleLike = {
  maxPerRequest: { toString(): string };
  maxPerMonth: { toString(): string };
};

export type ResolvedQuota = {
  maxPerRequest: number;
  maxPerMonth: number;
  isDefault: boolean;
};

/**
 * 额度按月归属，返回当前时间所在自然月的起止时刻。
 */
export function getQuotaMonthRange(now: Date): {
  start: Date;
  end: Date;
} {
  return {
    start: startOfMonth(now),
    end: endOfMonth(now),
  };
}

export function isInQuotaMonth(date: Date, now: Date): boolean {
  const { start, end } = getQuotaMonthRange(now);
  return date >= start && date <= end;
}

export function resolveQuota(
  hazardLevel: HazardLevel,
  rule?: QuotaRuleLike | null,
): ResolvedQuota {
  if (!rule) {
    const fallback = DEFAULT_QUOTA_BY_LEVEL[hazardLevel];
    return { ...fallback, isDefault: true };
  }
  return {
    maxPerRequest: Number(rule.maxPerRequest),
    maxPerMonth: Number(rule.maxPerMonth),
    isDefault: false,
  };
}
