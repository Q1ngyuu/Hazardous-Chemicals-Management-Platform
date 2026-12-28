import {
  AlertStatus,
  BatchStatus,
  Role,
  WarningLevel,
} from "@/generated/prisma/client";
import {
  assertTransition,
  canTransition,
} from "@/lib/domain/state-machine";
import {
  getRemainingDays,
  getWarningLevel,
} from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";

export type AlertActor = {
  id: string;
  name: string;
  role: Role;
};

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
export async function handleAlert(input: {
  actor: AlertActor;
  alertId: string;
  action: "ACK" | "RESOLVE";
  note: string;
  ip: string;
}): Promise<AlertStatus> {
  const alert = await prisma.alert.findUnique({
    where: { id: input.alertId },
    select: {
      id: true,
      status: true,
      level: true,
      batch: {
        select: { batchNo: true, chemical: { select: { name: true } } },
      },
    },
  });
  if (!alert) {
    throw new BusinessError("预警记录不存在");
  }
  const nextStatus =
    input.action === "ACK"
      ? AlertStatus.ACKNOWLEDGED
      : AlertStatus.RESOLVED;
  if (alert.status === AlertStatus.RESOLVED) {
    throw new BusinessError("该预警已解决");
  }
  if (
    input.action === "ACK" &&
    !canTransition("alert", alert.status, nextStatus)
  ) {
    throw new BusinessError("该预警已确认，无需重复确认");
  }
  if (
    input.action === "RESOLVE" &&
    alert.level === WarningLevel.L3
  ) {
    throw new BusinessError(
      "L3 过期批次需通过过期批次处置流程关闭，不能在预警页直接解决",
    );
  }
  if (
    input.action === "RESOLVE" &&
    !canTransition("alert", alert.status, nextStatus)
  ) {
    throw new BusinessError("该预警需先确认后再解决");
  }
  assertTransition("alert", alert.status, nextStatus);

  await prisma.$transaction(async (tx) => {
    const updated = await tx.alert.updateMany({
      where: { id: alert.id, status: alert.status },
      data: {
        status: nextStatus,
        handledBy: input.actor.id,
        handledAt: new Date(),
        note: input.note,
      },
    });
    if (updated.count !== 1) {
      throw new BusinessError("预警状态已变化，请刷新后重试");
    }
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Warning",
      action:
        input.action === "ACK"
          ? AUDIT_ACTIONS.ALERT_ACK
          : AUDIT_ACTIONS.ALERT_RESOLVE,
      targetType: "Alert",
      targetId: alert.id,
      detail: {
        level: alert.level,
        batchNo: alert.batch.batchNo,
        chemical: alert.batch.chemical.name,
        status: nextStatus,
        note: input.note,
      },
      ip: input.ip,
    });
  });

  return nextStatus;
}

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
      status: true,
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
      const lockSet = new Set(l3BatchIds);
      for (const batch of batches) {
        if (lockSet.has(batch.id) && batch.status !== BatchStatus.EXPIRED_LOCKED) {
          assertTransition(
            "batch",
            batch.status,
            BatchStatus.EXPIRED_LOCKED,
          );
        }
      }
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
