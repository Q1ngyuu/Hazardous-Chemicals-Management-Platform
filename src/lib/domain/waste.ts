import { WasteStatus } from "@/generated/prisma/client";
import {
  assertTransition,
  canTransition,
  STATE_TRANSITIONS,
} from "@/lib/domain/state-machine";

export const WASTE_TRANSITIONS = STATE_TRANSITIONS.waste;

export function canTransitionWaste(
  from: WasteStatus,
  to: WasteStatus,
): boolean {
  return canTransition("waste", from, to);
}

export function assertWasteTransition(
  from: WasteStatus,
  to: WasteStatus,
): void {
  assertTransition("waste", from, to);
}

export function getNextWasteStatus(
  current: WasteStatus,
): WasteStatus | null {
  return WASTE_TRANSITIONS[current][0] ?? null;
}
