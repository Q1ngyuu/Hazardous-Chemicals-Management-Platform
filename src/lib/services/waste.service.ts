import {
  AlertStatus,
  BatchStatus,
  InventoryTxType,
  Role,
  WasteStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { assertTransition } from "@/lib/domain/state-machine";
import { getNextWasteStatus } from "@/lib/domain/waste";
import { isExpired } from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";
import {
  SCRAP_WASTE_CATEGORY,
  WASTE_CATEGORIES,
} from "@/lib/waste-labels";

export type WasteActor = {
  id: string;
  name: string;
  role: Role;
};

const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getShanghaiDateStamp(date: Date): string {
  const parts = SHANGHAI_DATE_FORMATTER.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}${values.get("month")}${values.get("day")}`;
}

async function generateWasteNo(
  tx: Prisma.TransactionClient,
  now: Date,
): Promise<string> {
  const prefix = `WF-${getShanghaiDateStamp(now)}-`;
  const existing = await tx.wasteRecord.findMany({
    where: { wasteNo: { startsWith: prefix } },
    select: { wasteNo: true },
  });
  const maxSequence = existing.reduce((max, item) => {
    const sequence = Number(item.wasteNo.slice(prefix.length));
    return Number.isInteger(sequence) && sequence > max ? sequence : max;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(4, "0")}`;
}

function isRetryableTransactionError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    ((error as { code?: string }).code === "P2002" ||
      (error as { code?: string }).code === "P2034")
  );
}

function positiveQuantity(value: string, label: string): string {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) {
    throw new BusinessError(`${label}必须是最多三位小数的正数`);
  }
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new BusinessError(`${label}必须大于 0`);
  }
  return amount.toFixed(3);
}

function nullableText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function isExpiredBatch(batch: {
  expiryDate: Date;
  status: BatchStatus;
}): boolean {
  return (
    batch.status === BatchStatus.EXPIRED_LOCKED ||
    isExpired(batch.expiryDate)
  );
}

export async function createWaste(input: {
  actor: WasteActor;
  usageRecordId?: string | null;
  batchId?: string | null;
  chemicalName?: string;
  category: string;
  quantity: string;
  unit?: string;
  container?: string | null;
  generationDate: Date;
  storageLocation?: string | null;
  remark?: string | null;
  ip: string;
}) {
  if (
    !(await hasPermission(input.actor, PERMISSIONS.WASTE_CREATE))
  ) {
    throw new BusinessError("当前账号没有废液登记权限");
  }
  const category = input.category.trim();
  if (
    !WASTE_CATEGORIES.includes(
      category as (typeof WASTE_CATEGORIES)[number],
    )
  ) {
    throw new BusinessError("废液类别必须为废液、废固、废气或废弃试剂");
  }
  const quantity = positiveQuantity(input.quantity, "废液数量");

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          let requisitionId: string | null = null;
          let batchId: string | null = null;
          let chemicalName = input.chemicalName?.trim() ?? "";
          let unit = input.unit?.trim() ?? "";

          if (input.usageRecordId) {
            const usage = await tx.usageRecord.findUnique({
              where: { id: input.usageRecordId },
              select: {
                requisitionId: true,
                operatorId: true,
                requisition: {
                  select: {
                    applicantId: true,
                    batchId: true,
                    chemical: {
                      select: { name: true, unit: true },
                    },
                  },
                },
              },
            });
            if (!usage) {
              throw new BusinessError("关联的使用记录不存在");
            }
            if (
              usage.operatorId !== input.actor.id &&
              usage.requisition.applicantId !== input.actor.id
            ) {
              throw new BusinessError("只能关联自己的使用记录");
            }
            if (
              input.batchId &&
              input.batchId !== usage.requisition.batchId
            ) {
              throw new BusinessError(
                "关联批次与使用记录不一致",
              );
            }
            requisitionId = usage.requisitionId;
            batchId = usage.requisition.batchId;
            chemicalName = usage.requisition.chemical.name;
            unit = usage.requisition.chemical.unit;
          } else if (input.batchId) {
            const batch = await tx.batch.findUnique({
              where: { id: input.batchId },
              select: {
                id: true,
                chemical: { select: { name: true, unit: true } },
              },
            });
            if (!batch) {
              throw new BusinessError("关联批次不存在");
            }
            batchId = batch.id;
            chemicalName = batch.chemical.name;
            unit = batch.chemical.unit;
          } else {
            if (!chemicalName) {
              throw new BusinessError("化学品名称不能为空");
            }
            if (!unit) {
              throw new BusinessError("单位不能为空");
            }
          }

          const now = new Date();
          const wasteNo = await generateWasteNo(tx, now);
          const waste = await tx.wasteRecord.create({
            data: {
              wasteNo,
              requisitionId,
              batchId,
              chemicalName,
              category,
              quantity,
              unit,
              container: nullableText(input.container),
              generationDate: input.generationDate,
              storageLocation: nullableText(input.storageLocation),
              status: WasteStatus.GENERATED,
              handlerId: input.actor.id,
              createdById: input.actor.id,
              remark: nullableText(input.remark),
            },
            select: { id: true, wasteNo: true },
          });

          await writeAudit(tx, {
            userId: input.actor.id,
            userName: input.actor.name,
            role: input.actor.role,
            module: "Waste",
            action: AUDIT_ACTIONS.WASTE_REGISTER,
            targetType: "WasteRecord",
            targetId: waste.id,
            detail: {
              wasteNo: waste.wasteNo,
              chemicalName,
              category,
              quantity,
              unit,
              batchId,
              requisitionId,
            },
            ip: input.ip,
          });

          return waste;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (error instanceof BusinessError) {
        throw error;
      }
      if (isRetryableTransactionError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new BusinessError("废液登记失败，请稍后重试");
}

export async function advanceWaste(input: {
  actor: WasteActor;
  wasteId: string;
  storageLocation?: string | null;
  handoverDate?: Date | null;
  disposalCompany?: string | null;
  receiver?: string | null;
  disposalMethod?: string | null;
  disposalDate?: Date | null;
  ip: string;
}) {
  if (
    !(await hasPermission(input.actor, PERMISSIONS.WASTE_MANAGE))
  ) {
    throw new BusinessError("当前账号无权推进废液处置状态");
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const waste = await tx.wasteRecord.findUnique({
            where: { id: input.wasteId },
            select: {
              id: true,
              wasteNo: true,
              status: true,
              storageLocation: true,
              batchId: true,
              batch: {
                select: {
                  id: true,
                  batchNo: true,
                  expiryDate: true,
                  availableQuantity: true,
                  status: true,
                },
              },
            },
          });
          if (!waste) {
            throw new BusinessError("废液记录不存在");
          }
          const nextStatus = getNextWasteStatus(waste.status);
          if (!nextStatus) {
            throw new BusinessError("该废液记录已完成处置");
          }
          assertTransition("waste", waste.status, nextStatus);

          const now = new Date();
          let updateData: Prisma.WasteRecordUncheckedUpdateManyInput = {
            status: nextStatus,
            handlerId: input.actor.id,
          };
          let storageLocation: string | null = null;
          let handoverDate: Date | null = null;
          let disposalCompany: string | null = null;
          let receiver: string | null = null;
          let disposalMethod: string | null = null;

          if (nextStatus === WasteStatus.TEMP_STORED) {
            storageLocation = nullableText(input.storageLocation);
            if (!storageLocation) {
              throw new BusinessError("暂存时必须填写暂存位置");
            }
            updateData = {
              ...updateData,
              storageLocation,
            };
          } else if (nextStatus === WasteStatus.HANDED_OVER) {
            handoverDate = input.handoverDate ?? null;
            disposalCompany = nullableText(input.disposalCompany);
            receiver = nullableText(input.receiver);
            if (!handoverDate) {
              throw new BusinessError("移交时必须填写移交日期");
            }
            if (!disposalCompany) {
              throw new BusinessError("移交时必须填写处置单位");
            }
            if (!receiver) {
              throw new BusinessError("移交时必须填写接收人");
            }
            updateData = {
              ...updateData,
              handoverDate,
              disposalCompany,
              receiver,
            };
          } else if (nextStatus === WasteStatus.DISPOSED) {
            disposalMethod = nullableText(input.disposalMethod);
            const disposalDate = input.disposalDate ?? null;
            if (!disposalMethod) {
              throw new BusinessError("处置时必须填写处置方式");
            }
            if (!disposalDate) {
              throw new BusinessError("处置时必须填写处置日期");
            }
            updateData = {
              ...updateData,
              disposalMethod,
              disposedAt: disposalDate,
            };
          }

          const updated = await tx.wasteRecord.updateMany({
            where: { id: waste.id, status: waste.status },
            data: updateData,
          });
          if (updated.count !== 1) {
            throw new BusinessError(
              "废液记录状态已变化，请刷新后重试",
            );
          }

          await writeAudit(tx, {
            userId: input.actor.id,
            userName: input.actor.name,
            role: input.actor.role,
            module: "Waste",
            action:
              nextStatus === WasteStatus.TEMP_STORED
                ? AUDIT_ACTIONS.WASTE_TEMP_STORE
                : nextStatus === WasteStatus.HANDED_OVER
                  ? AUDIT_ACTIONS.WASTE_HANDOVER
                  : AUDIT_ACTIONS.WASTE_DISPOSE,
            targetType: "WasteRecord",
            targetId: waste.id,
            detail: {
              wasteNo: waste.wasteNo,
              previousStatus: waste.status,
              nextStatus,
              storageLocation,
              handoverDate: handoverDate?.toISOString() ?? null,
              disposalCompany,
              receiver,
              disposalMethod,
              disposedAt:
                nextStatus === WasteStatus.DISPOSED
                  ? input.disposalDate?.toISOString() ?? null
                  : null,
            },
            ip: input.ip,
          });

          if (
            nextStatus === WasteStatus.DISPOSED &&
            waste.batch &&
            waste.batch.status !== BatchStatus.DISPOSED &&
            isExpiredBatch(waste.batch)
          ) {
            const remaining = Number(waste.batch.availableQuantity);
            assertTransition(
              "batch",
              waste.batch.status,
              BatchStatus.DISPOSED,
            );
            await tx.batch.update({
              where: { id: waste.batch.id },
              data: {
                status: BatchStatus.DISPOSED,
                availableQuantity: "0.000",
              },
            });
            await tx.inventoryTransaction.create({
              data: {
                batchId: waste.batch.id,
                type: InventoryTxType.SCRAP,
                quantity: (-remaining).toFixed(3),
                balanceAfter: "0.000",
                refType: "WASTE",
                refId: waste.id,
                operatorId: input.actor.id,
                remark: "过期批次报废处置",
              },
            });
            const activeAlerts = await tx.alert.findMany({
              where: {
                batchId: waste.batch.id,
                status: { not: AlertStatus.RESOLVED },
              },
              select: { id: true, status: true },
            });
            for (const alert of activeAlerts) {
              if (alert.status === AlertStatus.OPEN) {
                assertTransition(
                  "alert",
                  AlertStatus.OPEN,
                  AlertStatus.ACKNOWLEDGED,
                );
                assertTransition(
                  "alert",
                  AlertStatus.ACKNOWLEDGED,
                  AlertStatus.RESOLVED,
                );
              } else {
                assertTransition(
                  "alert",
                  alert.status,
                  AlertStatus.RESOLVED,
                );
              }
            }
            await tx.alert.updateMany({
              where: {
                batchId: waste.batch.id,
                status: { not: AlertStatus.RESOLVED },
              },
              data: {
                status: AlertStatus.RESOLVED,
                handledBy: input.actor.id,
                handledAt: now,
                note: "过期批次报废处置完成",
              },
            });
            await writeAudit(tx, {
              userId: input.actor.id,
              userName: input.actor.name,
              role: input.actor.role,
              module: "Waste",
              action: AUDIT_ACTIONS.BATCH_SCRAP,
              targetType: "Batch",
              targetId: waste.batch.id,
              detail: {
                batchNo: waste.batch.batchNo,
                wasteNo: waste.wasteNo,
                remaining,
                balanceAfter: 0,
              },
              ip: input.ip,
            });
          }

          return nextStatus;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (error instanceof BusinessError) {
        throw error;
      }
      if (isRetryableTransactionError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new BusinessError("废液状态推进失败，请稍后重试");
}

export async function createScrapWasteForBatch(input: {
  actor: WasteActor;
  batchId: string;
  ip: string;
}) {
  if (
    !(await hasPermission(input.actor, PERMISSIONS.WASTE_MANAGE))
  ) {
    throw new BusinessError("当前账号无权创建过期批次报废记录");
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const batch = await tx.batch.findUnique({
            where: { id: input.batchId },
            select: {
              id: true,
              batchNo: true,
              status: true,
              expiryDate: true,
              availableQuantity: true,
              unit: true,
              storageLocation: true,
              chemical: { select: { name: true } },
              wasteRecords: {
                orderBy: { createdAt: "desc" },
                select: {
                  id: true,
                  wasteNo: true,
                  status: true,
                },
              },
            },
          });
          if (!batch) {
            throw new BusinessError("批次不存在");
          }
          if (batch.status === BatchStatus.DISPOSED) {
            throw new BusinessError("该批次已完成报废处置");
          }
          if (!isExpiredBatch(batch)) {
            throw new BusinessError("只有过期批次可以发起报废处置");
          }

          const existing = batch.wasteRecords.find(
            (waste) => waste.status !== WasteStatus.DISPOSED,
          );
          if (existing) {
            return { ...existing, created: false };
          }

          const now = new Date();
          const wasteNo = await generateWasteNo(tx, now);
          const waste = await tx.wasteRecord.create({
            data: {
              wasteNo,
              batchId: batch.id,
              chemicalName: batch.chemical.name,
              category: SCRAP_WASTE_CATEGORY,
              quantity: batch.availableQuantity.toFixed(3),
              unit: batch.unit,
              container: "原包装",
              generationDate: now,
              storageLocation: batch.storageLocation,
              status: WasteStatus.GENERATED,
              handlerId: input.actor.id,
              createdById: input.actor.id,
              remark: "过期批次报废处置",
            },
            select: { id: true, wasteNo: true },
          });

          await writeAudit(tx, {
            userId: input.actor.id,
            userName: input.actor.name,
            role: input.actor.role,
            module: "Waste",
            action: AUDIT_ACTIONS.WASTE_SCRAP_CREATE,
            targetType: "WasteRecord",
            targetId: waste.id,
            detail: {
              batchNo: batch.batchNo,
              wasteNo: waste.wasteNo,
              quantity: batch.availableQuantity.toString(),
              unit: batch.unit,
            },
            ip: input.ip,
          });

          return { ...waste, created: true };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (error instanceof BusinessError) {
        throw error;
      }
      if (isRetryableTransactionError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new BusinessError("创建报废记录失败，请稍后重试");
}
