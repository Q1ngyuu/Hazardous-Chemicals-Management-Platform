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
  if (params.message === "synced") {
    return {
      tone: "success",
      text: `预警扫描完成：扫描 ${params.scanned ?? "0"} 个批次，新增 ${
        params.created ?? "0"
      } 条，更新 ${params.updated ?? "0"} 条，锁定 ${
        params.locked ?? "0"
      } 个批次`,
    };
  }
  if (params.error) {
    return { tone: "error", text: params.error };
  }
  return null;
}
