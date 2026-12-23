import { describe, expect, it } from "vitest";

import { chemicalFormSchema } from "@/lib/validators/chemical";

const base = {
  code: "C-TEST",
  name: "测试化学品",
  casNo: "",
  category: "有机溶剂",
  hazardLevel: "NORMAL",
  unit: "L",
  spec: "",
  storageCondition: "",
  shelfLifeMonths: "",
  nearExpiryDays: "30",
  criticalExpiryDays: "7",
  safeStock: "",
  remark: "",
};

describe("chemicalFormSchema", () => {
  it("接受默认阈值 30 / 7", () => {
    const parsed = chemicalFormSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nearExpiryDays).toBe(30);
      expect(parsed.data.criticalExpiryDays).toBe(7);
    }
  });

  it("拒绝 critical 等于 near", () => {
    const parsed = chemicalFormSchema.safeParse({
      ...base,
      nearExpiryDays: "7",
      criticalExpiryDays: "7",
    });
    expect(parsed.success).toBe(false);
  });

  it("拒绝 critical 大于 near", () => {
    const parsed = chemicalFormSchema.safeParse({
      ...base,
      nearExpiryDays: "7",
      criticalExpiryDays: "8",
    });
    expect(parsed.success).toBe(false);
  });

  it("空白阈值使用默认值 30 / 7", () => {
    const parsed = chemicalFormSchema.safeParse({
      ...base,
      nearExpiryDays: "",
      criticalExpiryDays: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nearExpiryDays).toBe(30);
      expect(parsed.data.criticalExpiryDays).toBe(7);
    }
  });
});
