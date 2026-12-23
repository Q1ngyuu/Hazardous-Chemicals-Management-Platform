import { describe, expect, it } from "vitest";

import { HazardLevel } from "@/generated/prisma/client";
import {
  DEFAULT_QUOTA_BY_LEVEL,
  resolveQuota,
} from "@/lib/domain/quota";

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
