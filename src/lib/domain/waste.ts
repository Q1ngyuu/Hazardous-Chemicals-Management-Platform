import { WasteStatus } from "@/generated/prisma/client";

export const WASTE_TRANSITIONS: Record<
  WasteStatus,
  readonly WasteStatus[]
> = {
  [WasteStatus.GENERATED]: [WasteStatus.TEMP_STORED],
  [WasteStatus.TEMP_STORED]: [WasteStatus.HANDED_OVER],
  [WasteStatus.HANDED_OVER]: [WasteStatus.DISPOSED],
  [WasteStatus.DISPOSED]: [],
};

export function canTransitionWaste(
  from: WasteStatus,
  to: WasteStatus,
): boolean {
  return WASTE_TRANSITIONS[from].includes(to);
}

export function assertWasteTransition(
  from: WasteStatus,
  to: WasteStatus,
): void {
  if (!canTransitionWaste(from, to)) {
    throw new Error(`不允许的废液状态流转：${from} → ${to}`);
  }
}

export function getNextWasteStatus(
  current: WasteStatus,
): WasteStatus | null {
  return WASTE_TRANSITIONS[current][0] ?? null;
}
