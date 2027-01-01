import { z } from "zod";

/**
 * 列表页查询参数统一收敛：超长或非法值降级为默认值，避免把任意字符串
 * 直接传入 Prisma 查询条件。
 */
export const searchTextParamSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .catch(undefined);

export const filterTextParamSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .catch(undefined);

export const pageParamSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(100_000)
  .optional()
  .catch(undefined);

export const dateTextParamSchema = z
  .string()
  .trim()
  .max(10)
  .optional()
  .catch(undefined);
