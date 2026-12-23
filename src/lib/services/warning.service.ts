import {
  BatchStatus,
  WarningLevel,
} from "@/generated/prisma/client";
import {
  getRemainingDays,
  getWarningLevel,
} from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";

export type SyncWarningsResult = {
  scanned: number;
  created: number;
  locked: number;
};

function alertMessage(
  level: WarningLevel,
  remainingDays: number,
): string {
  if (level === WarningLevel.L3) {
    return `批次已过期 ${Math.abs(remainingDays)} 天，系统已锁定，禁止领用与出库`;
  }
  if (level === WarningLevel.L2) {
    return remainingDays === 0
      ? "批次今天到期，请立即处理"
      : `批次将在 ${remainingDays} 天内过期，请尽快处理`;
  }
  return `批次将在 ${remainingDays} 天后过期，请关注使用计划`;
}

/**
 * 扫描可用量大于 0 且仍在库（含已过期锁定）的批次，按当前日期计算预警级别。
 * 同一批次同级别只会有一条 Alert；已存在的记录保留原状态。
 */
export async function syncWarnings(): Promise<SyncWarningsResult> {
  const batches = await prisma.batch.findMany({
    where: {
      availableQuantity: { gt: 0 },
      status: {
        in: [BatchStatus.IN_STOCK, BatchStatus.EXPIRED_LOCKED],
      },
    },
    select: {
      id: true,
      expiryDate: true,
      chemical: {
        select: {
          nearExpiryDays: true,
          criticalExpiryDays: true,
        },
      },
    },
  });

  const today = new Date();
  const candidates: Array<{
    batchId: string;
    level: WarningLevel;
    message: string;
    detectedAt: Date;
  }> = [];
  const l3BatchIds: string[] = [];

  for (const batch of batches) {
    const level = getWarningLevel(
      { expiryDate: batch.expiryDate },
      {
        nearExpiryDays: batch.chemical.nearExpiryDays,
        criticalExpiryDays: batch.chemical.criticalExpiryDays,
      },
      today,
    );
    if (level === "NORMAL") {
      continue;
    }

    const remainingDays = getRemainingDays(
      { expiryDate: batch.expiryDate },
      today,
    );
    candidates.push({
      batchId: batch.id,
      level,
      message: alertMessage(level, remainingDays),
      detectedAt: today,
    });
    if (level === WarningLevel.L3) {
      l3BatchIds.push(batch.id);
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.alert.createMany({
      data: candidates,
      skipDuplicates: true,
    });

    let locked = 0;
    if (l3BatchIds.length > 0) {
      const update = await tx.batch.updateMany({
        where: {
          id: { in: l3BatchIds },
          status: { not: BatchStatus.EXPIRED_LOCKED },
        },
        data: { status: BatchStatus.EXPIRED_LOCKED },
      });
      locked = update.count;
    }

    return { created: created.count, locked };
  });

  return {
    scanned: batches.length,
    created: result.created,
    locked: result.locked,
  };
}
