import { describe, expect, it } from "vitest";

import { WasteStatus } from "@/generated/prisma/client";
import {
  assertWasteTransition,
  canTransitionWaste,
  getNextWasteStatus,
} from "@/lib/domain/waste";

describe("废液状态机", () => {
  it("按 GENERATED → TEMP_STORED → HANDED_OVER → DISPOSED 顺序流转", () => {
    expect(getNextWasteStatus(WasteStatus.GENERATED)).toBe(
      WasteStatus.TEMP_STORED,
    );
    expect(getNextWasteStatus(WasteStatus.TEMP_STORED)).toBe(
      WasteStatus.HANDED_OVER,
    );
    expect(getNextWasteStatus(WasteStatus.HANDED_OVER)).toBe(
      WasteStatus.DISPOSED,
    );
    expect(getNextWasteStatus(WasteStatus.DISPOSED)).toBeNull();
  });

  it("拒绝跳步流转", () => {
    expect(
      canTransitionWaste(WasteStatus.GENERATED, WasteStatus.HANDED_OVER),
    ).toBe(false);
    expect(
      canTransitionWaste(WasteStatus.GENERATED, WasteStatus.DISPOSED),
    ).toBe(false);
    expect(
      canTransitionWaste(WasteStatus.TEMP_STORED, WasteStatus.DISPOSED),
    ).toBe(false);
    expect(
      canTransitionWaste(WasteStatus.HANDED_OVER, WasteStatus.TEMP_STORED),
    ).toBe(false);
  });

  it("拒绝已处置记录继续流转", () => {
    expect(
      canTransitionWaste(WasteStatus.DISPOSED, WasteStatus.TEMP_STORED),
    ).toBe(false);
    expect(
      () =>
        assertWasteTransition(
          WasteStatus.DISPOSED,
          WasteStatus.TEMP_STORED,
        ),
    ).toThrow("不允许的废液状态流转");
  });

  it("允许单步合法流转", () => {
    expect(
      canTransitionWaste(WasteStatus.GENERATED, WasteStatus.TEMP_STORED),
    ).toBe(true);
    expect(
      canTransitionWaste(
        WasteStatus.TEMP_STORED,
        WasteStatus.HANDED_OVER,
      ),
    ).toBe(true);
    expect(
      canTransitionWaste(WasteStatus.HANDED_OVER, WasteStatus.DISPOSED),
    ).toBe(true);
    expect(() =>
      assertWasteTransition(
        WasteStatus.HANDED_OVER,
        WasteStatus.DISPOSED,
      ),
    ).not.toThrow();
  });
});
