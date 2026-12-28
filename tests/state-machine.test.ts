import { describe, expect, it } from "vitest";

import {
  AlertStatus,
  BatchStatus,
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";
import {
  assertTransition,
  canTransition,
} from "@/lib/domain/state-machine";

describe("集中式状态机", () => {
  it("领用单拒绝跳步流转", () => {
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.PENDING_TEACHER,
        RequisitionStatus.ISSUED,
      ),
    ).toBe(false);
    expect(() =>
      assertTransition(
        "requisition",
        RequisitionStatus.PENDING_TEACHER,
        RequisitionStatus.ISSUED,
      ),
    ).toThrow("不允许的状态流转");
  });

  it("领用单允许要求的审批与领用流转", () => {
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.PENDING_TEACHER,
        RequisitionStatus.APPROVED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.PENDING_SAFETY,
        RequisitionStatus.APPROVED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.APPROVED,
        RequisitionStatus.ISSUED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.ISSUED,
        RequisitionStatus.USED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "requisition",
        RequisitionStatus.USED,
        RequisitionStatus.ISSUED,
      ),
    ).toBe(false);
  });

  it("批次状态表包含库存、锁定、耗尽与报废通路", () => {
    for (const [from, to] of [
      [BatchStatus.IN_STOCK, BatchStatus.EXHAUSTED],
      [BatchStatus.IN_STOCK, BatchStatus.EXPIRED_LOCKED],
      [BatchStatus.IN_STOCK, BatchStatus.DISPOSED],
      [BatchStatus.EXPIRED_LOCKED, BatchStatus.DISPOSED],
      [BatchStatus.EXHAUSTED, BatchStatus.IN_STOCK],
      [BatchStatus.EXHAUSTED, BatchStatus.EXPIRED_LOCKED],
    ] as const) {
      expect(canTransition("batch", from, to)).toBe(true);
    }
    expect(
      canTransition("batch", BatchStatus.DISPOSED, BatchStatus.IN_STOCK),
    ).toBe(false);
  });

  it("废液与预警状态链按顺序推进", () => {
    expect(
      canTransition(
        "waste",
        WasteStatus.GENERATED,
        WasteStatus.TEMP_STORED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "waste",
        WasteStatus.GENERATED,
        WasteStatus.DISPOSED,
      ),
    ).toBe(false);
    expect(
      canTransition(
        "alert",
        AlertStatus.OPEN,
        AlertStatus.ACKNOWLEDGED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "alert",
        AlertStatus.ACKNOWLEDGED,
        AlertStatus.RESOLVED,
      ),
    ).toBe(true);
    expect(
      canTransition(
        "alert",
        AlertStatus.OPEN,
        AlertStatus.RESOLVED,
      ),
    ).toBe(false);
    expect(
      canTransition("alert", AlertStatus.RESOLVED, AlertStatus.OPEN),
    ).toBe(false);
  });
});
