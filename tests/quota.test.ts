import { describe, expect, it } from "vitest";

import { HazardLevel } from "@/generated/prisma/client";
import {
  DEFAULT_QUOTA_BY_LEVEL,
  getQuotaMonthRange,
  isInQuotaMonth,
  resolveQuota,
  type ResolvedQuota,
} from "@/lib/domain/quota";
import { BusinessError } from "@/lib/services/business-error";
import { assertQuotaForRequest } from "@/lib/services/quota.service";

describe("resolveQuota", () => {
  it("未配置额度规则时按等级默认值并标记 isDefault", () => {
    expect(resolveQuota(HazardLevel.NORMAL, null)).toEqual({
      ...DEFAULT_QUOTA_BY_LEVEL.NORMAL,
      isDefault: true,
    });
    expect(resolveQuota(HazardLevel.CONTROLLED)).toEqual({
      ...DEFAULT_QUOTA_BY_LEVEL.CONTROLLED,
      isDefault: true,
    });
    expect(resolveQuota(HazardLevel.HIGH_RISK)).toEqual({
      ...DEFAULT_QUOTA_BY_LEVEL.HIGH_RISK,
      isDefault: true,
    });
  });

  it("配置了 QuotaRule 时使用规则数值", () => {
    expect(
      resolveQuota(HazardLevel.NORMAL, {
        maxPerRequest: "1.500",
        maxPerMonth: "8.000",
      }),
    ).toEqual({
      maxPerRequest: 1.5,
      maxPerMonth: 8,
      isDefault: false,
    });
  });
});

describe("assertQuotaForRequest 额度边界", () => {
  const quota: ResolvedQuota = {
    maxPerRequest: 1,
    maxPerMonth: 5,
    isDefault: false,
  };

  it("单次申请恰好等于上限时允许", () => {
    expect(() =>
      assertQuotaForRequest({
        quantity: 1,
        usedThisMonth: 0,
        quota,
        unit: "L",
      }),
    ).not.toThrow();
  });

  it("单次申请超过上限时拒绝", () => {
    expect(() =>
      assertQuotaForRequest({
        quantity: 1.001,
        usedThisMonth: 0,
        quota,
        unit: "L",
      }),
    ).toThrow("超过该等级的单次领用额度");
  });

  it("本月累计恰好等于上限时允许，超过时拒绝", () => {
    expect(() =>
      assertQuotaForRequest({
        quantity: 1,
        usedThisMonth: 4,
        quota,
        unit: "L",
      }),
    ).not.toThrow();
    expect(() =>
      assertQuotaForRequest({
        quantity: 1,
        usedThisMonth: 4.001,
        quota,
        unit: "L",
      }),
    ).toThrow("超过该等级的月度领用额度");
  });

  it("默认额度超限时给出明确提示", () => {
    expect(() =>
      assertQuotaForRequest({
        quantity: 0.2,
        usedThisMonth: 0,
        quota: { maxPerRequest: 0.1, maxPerMonth: 0.5, isDefault: true },
        unit: "L",
      }),
    ).toThrow("未配置额度规则，按默认单次额度");
  });

  it("抛出的是 BusinessError", () => {
    try {
      assertQuotaForRequest({
        quantity: 6,
        usedThisMonth: 0,
        quota,
        unit: "L",
      });
      throw new Error("应该抛出额度错误");
    } catch (error) {
      expect(error).toBeInstanceOf(BusinessError);
    }
  });
});

describe("额度月份归属", () => {
  it("返回当前自然月的起止时刻", () => {
    const { start, end } = getQuotaMonthRange(new Date(2026, 0, 15, 12));
    expect(start).toEqual(new Date(2026, 0, 1, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 0, 31, 23, 59, 59, 999));
  });

  it("月末最后一毫秒计入本月，下月第一毫秒不计入", () => {
    const now = new Date(2026, 0, 15, 12);
    expect(isInQuotaMonth(new Date(2026, 0, 31, 23, 59, 59, 999), now)).toBe(
      true,
    );
    expect(isInQuotaMonth(new Date(2026, 1, 1, 0, 0, 0, 0), now)).toBe(false);
    expect(isInQuotaMonth(new Date(2025, 11, 31, 23, 59, 59, 999), now)).toBe(
      false,
    );
  });
});
