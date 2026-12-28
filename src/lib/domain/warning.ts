import { WarningLevel } from "@/generated/prisma/client";

export type ComputedWarningLevel = WarningLevel | "NORMAL";

export type WarningBatch = {
  expiryDate: Date;
};

export type WarningConfig = {
  nearExpiryDays?: number;
  criticalExpiryDays?: number;
};

const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function shanghaiDayNumber(date: Date): number {
  const parts = SHANGHAI_DATE_FORMATTER.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = Number(values.get("year"));
  const month = Number(values.get("month"));
  const day = Number(values.get("day"));
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function getRemainingDays(
  batch: WarningBatch,
  today?: Date,
): number;
export function getRemainingDays(expiryDate: Date, today?: Date): number;
export function getRemainingDays(
  input: WarningBatch | Date,
  today: Date = new Date(),
): number {
  const expiryDate = input instanceof Date ? input : input.expiryDate;
  return shanghaiDayNumber(expiryDate) - shanghaiDayNumber(today);
}

export function isExpired(
  input: WarningBatch | Date,
  today: Date = new Date(),
): boolean {
  const remaining =
    input instanceof Date
      ? getRemainingDays(input, today)
      : getRemainingDays(input, today);
  return remaining < 0;
}

export function getWarningLevel(
  batch: WarningBatch,
  config: WarningConfig,
  today: Date = new Date(),
): ComputedWarningLevel {
  const remainingDays = getRemainingDays(batch, today);
  const nearExpiryDays = config.nearExpiryDays ?? 30;
  const criticalExpiryDays = config.criticalExpiryDays ?? 7;

  if (remainingDays < 0) {
    return WarningLevel.L3;
  }
  if (remainingDays <= criticalExpiryDays) {
    return WarningLevel.L2;
  }
  if (remainingDays <= nearExpiryDays) {
    return WarningLevel.L1;
  }
  return "NORMAL";
}
