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
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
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
  updated: number;
  locked: number;
};

export type WarningSyncActor = {
  id: string | null;
  name: string;
  role: Role;
};

export type WarningScanSummary = {
  at: Date;
  userName: string;
  source: string | null;
  result: SyncWarningsResult;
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
  if (!(await hasPermission(input.actor, PERMISSIONS.WARNING_MANAGE))) {
    throw new BusinessError("当前账号无权处理预警");
  }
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
    const existingAlerts = await tx.alert.findMany({
      where: {
        batchId: { in: candidates.map((candidate) => candidate.batchId) },
        level: { in: candidates.map((candidate) => candidate.level) },
      },
      select: {
        batchId: true,
        level: true,
        message: true,
        status: true,
      },
    });
    const existingByKey = new Map(
      existingAlerts.map((alert) => [
        `${alert.batchId}:${alert.level}`,
        alert,
      ]),
    );
    const newCandidates = candidates.filter(
      (candidate) =>
        !existingByKey.has(`${candidate.batchId}:${candidate.level}`),
    );
    const updatedCandidates = candidates.filter((candidate) => {
      const existing = existingByKey.get(
        `${candidate.batchId}:${candidate.level}`,
      );
      return (
        existing &&
        existing.status !== AlertStatus.RESOLVED &&
        existing.message !== candidate.message
      );
    });

    const created = await tx.alert.createMany({
      data: newCandidates,
      skipDuplicates: true,
    });

    let updated = 0;
    for (const candidate of updatedCandidates) {
      const update = await tx.alert.updateMany({
        where: {
          batchId: candidate.batchId,
          level: candidate.level,
          status: { not: AlertStatus.RESOLVED },
          message: { not: candidate.message },
        },
        data: { message: candidate.message },
      });
      updated += update.count;
    }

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

    return { created: created.count, updated, locked };
  });

  return {
    scanned: batches.length,
    created: result.created,
    updated: result.updated,
    locked: result.locked,
  };
}

export async function runWarningSync(input: {
  actor: WarningSyncActor;
  source: "manual" | "cron";
  ip?: string | null;
}): Promise<SyncWarningsResult> {
  const result = await syncWarnings();
  await prisma.$transaction(async (tx) => {
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Warning",
      action: AUDIT_ACTIONS.ALERT_SYNC,
      targetType: "Alert",
      targetId: "batch",
      detail: { ...result, source: input.source },
      ip: input.ip ?? null,
    });
  });
  return result;
}

export async function getLatestWarningScan(): Promise<WarningScanSummary | null> {
  const log = await prisma.auditLog.findFirst({
    where: { action: AUDIT_ACTIONS.ALERT_SYNC },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      userName: true,
      detail: true,
    },
  });
  if (!log) {
    return null;
  }
  const detail =
    log.detail && typeof log.detail === "object"
      ? (log.detail as Record<string, unknown>)
      : {};
  const numberValue = (value: unknown) => {
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value) || 0;
    return 0;
  };
  return {
    at: log.createdAt,
    userName: log.userName,
    source: typeof detail.source === "string" ? detail.source : null,
    result: {
      scanned: numberValue(detail.scanned),
      created: numberValue(detail.created),
      updated: numberValue(detail.updated),
      locked: numberValue(detail.locked),
    },
  };
}
