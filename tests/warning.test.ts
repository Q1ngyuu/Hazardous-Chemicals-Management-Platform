import { describe, expect, it } from "vitest";

import { WarningLevel } from "@/generated/prisma/client";
import {
  getRemainingDays,
  getWarningLevel,
} from "@/lib/domain/warning";

const today = new Date("2026-01-01T04:00:00.000Z"); // 2026-01-01 12:00 Asia/Shanghai
const config = { nearExpiryDays: 30, criticalExpiryDays: 7 };

function daysFromToday(days: number) {
  return new Date(today.getTime() + days * 86_400_000);
}

describe("getRemainingDays", () => {
  it("按 Asia/Shanghai 自然日计算，忽略时分秒", () => {
    const expiry = new Date("2026-12-31T16:00:00.000Z"); // 2027-01-01 00:00 上海
    expect(
      getRemainingDays({ expiryDate: expiry }, new Date("2026-12-31T15:59:00.000Z")),
    ).toBe(1);
    expect(
      getRemainingDays({ expiryDate: expiry }, new Date("2026-12-31T16:30:00.000Z")),
    ).toBe(0);
    expect(
      getRemainingDays(expiry, new Date("2026-12-31T15:59:00.000Z")),
    ).toBe(1);
  });
});

describe("getWarningLevel", () => {
  it.each([
    [31, "NORMAL"],
    [30, WarningLevel.L1],
    [8, WarningLevel.L1],
    [7, WarningLevel.L2],
    [0, WarningLevel.L2],
    [-1, WarningLevel.L3],
  ])("剩余 %i 天时为 %s", (days, expected) => {
    expect(
      getWarningLevel(
        { expiryDate: daysFromToday(days) },
        config,
        today,
      ),
    ).toBe(expected);
  });

  it("未传阈值时使用默认 30 / 7", () => {
    expect(
      getWarningLevel({ expiryDate: daysFromToday(30) }, {}, today),
    ).toBe(WarningLevel.L1);
    expect(
      getWarningLevel({ expiryDate: daysFromToday(7) }, {}, today),
    ).toBe(WarningLevel.L2);
    expect(
      getWarningLevel({ expiryDate: daysFromToday(31) }, {}, today),
    ).toBe("NORMAL");
  });
});
