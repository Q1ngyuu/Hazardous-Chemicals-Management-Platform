import { z } from "zod";

export const warningSyncFlashSchema = z.object({
  message: z.string().trim().max(50).optional().catch(undefined),
  error: z.string().trim().max(500).optional().catch(undefined),
  scanned: z.coerce.number().int().min(0).max(10_000_000).optional().catch(undefined),
  created: z.coerce.number().int().min(0).max(10_000_000).optional().catch(undefined),
  updated: z.coerce.number().int().min(0).max(10_000_000).optional().catch(undefined),
  locked: z.coerce.number().int().min(0).max(10_000_000).optional().catch(undefined),
});

export type WarningSyncFlashParams = {
  message?: string;
  error?: string;
  scanned?: string;
  created?: string;
  updated?: string;
  locked?: string;
};

export function getWarningSyncFlash(
  params: WarningSyncFlashParams,
): { tone: "success" | "error"; text: string } | null {
  const data = warningSyncFlashSchema.parse(params);
  if (data.message === "synced") {
    return {
      tone: "success",
      text: `预警扫描完成：扫描 ${data.scanned ?? 0} 个批次，新增 ${
        data.created ?? 0
      } 条，更新 ${data.updated ?? 0} 条，锁定 ${
        data.locked ?? 0
      } 个批次`,
    };
  }
  if (data.error) {
    return { tone: "error", text: data.error };
  }
  return null;
}
