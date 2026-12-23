import { z } from "zod";

import { HazardLevel } from "@/generated/prisma/client";

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => value || null);

const optionalInt = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : Number(value),
  z.number().int().min(0).max(10000).optional(),
);

const optionalDecimal = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : Number(value),
  z.number().min(0).max(999_999_999.999).optional(),
);

export const chemicalFormSchema = z
  .object({
    code: z.string().trim().min(1, "化学品编码不能为空").max(50),
    name: z.string().trim().min(1, "化学品名称不能为空").max(100),
    casNo: optionalText,
    category: z.string().trim().min(1, "分类不能为空").max(100),
    hazardLevel: z.enum([
      HazardLevel.NORMAL,
      HazardLevel.CONTROLLED,
      HazardLevel.HIGH_RISK,
    ]),
    unit: z.string().trim().min(1, "单位不能为空").max(20),
    spec: optionalText,
    storageCondition: optionalText,
    shelfLifeMonths: optionalInt,
    nearExpiryDays: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === ""
          ? 30
          : Number(value),
      z.number().int().min(0).max(3650),
    ),
    criticalExpiryDays: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === ""
          ? 7
          : Number(value),
      z.number().int().min(0).max(3650),
    ),
    safeStock: optionalDecimal,
    remark: optionalText,
  })
  .refine(
    (data) => data.criticalExpiryDays < data.nearExpiryDays,
    {
      message: "临界过期阈值必须小于临期阈值",
      path: ["criticalExpiryDays"],
    },
  );

export type ChemicalFormData = z.infer<typeof chemicalFormSchema>;
