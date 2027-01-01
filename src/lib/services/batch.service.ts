import { isAfter } from "date-fns";

import {
  BatchStatus,
  HazardLevel,
  InventoryTxType,
  RequisitionStatus,
  Role,
  UserStatus,
  WarningLevel,
  WasteStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { assertTransition } from "@/lib/domain/state-machine";
import {
  getRemainingDays,
  getWarningLevel,
  isExpired,
  type ComputedWarningLevel,
} from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";

export type ServiceActor = {
  id: string;
  name: string;
  role: Role;
};

export type BatchListFilters = {
  chemicalQuery: string;
  batchNo: string;
  status: BatchStatus | null;
  warningLevel: ComputedWarningLevel | null;
  page: number;
  pageSize: number;
};

export type BatchListItem = {
  id: string;
  batchNo: string;
  chemicalId: string;
  chemicalCode: string;
  chemicalName: string;
  hazardLevel: HazardLevel;
  availableQuantity: string;
  initialQuantity: string;
  unit: string;
  storageLocation: string | null;
  expiryDate: Date;
  remainingDays: number;
  status: BatchStatus;
  warningLevel: ComputedWarningLevel;
};

export type BatchListResult = {
  items: BatchListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type KeeperOption = {
  id: string;
  name: string;
  username: string;
  role: Role;
};

export type BatchDetail = {
  id: string;
  batchNo: string;
  chemicalId: string;
  chemicalCode: string;
  chemicalName: string;
  chemicalHazardLevel: HazardLevel;
  chemicalEnabled: boolean;
  productionDate: Date | null;
  expiryDate: Date;
  inboundDate: Date;
  initialQuantity: string;
  availableQuantity: string;
  unit: string;
  supplier: string | null;
  storageLocation: string | null;
  status: BatchStatus;
  remark: string | null;
  remainingDays: number;
  warningLevel: ComputedWarningLevel;
  keeper: { name: string; username: string } | null;
  transactions: Array<{
    id: string;
    type: InventoryTxType;
    quantity: string;
    balanceAfter: string;
    refType: string | null;
    refId: string | null;
    remark: string | null;
    createdAt: Date;
    operatorName: string;
  }>;
  requisitions: Array<{
    id: string;
    requisitionNo: string;
    quantity: string;
    unit: string;
    status: RequisitionStatus;
    createdAt: Date;
    applicantName: string;
  }>;
  wasteRecords: Array<{
    id: string;
    wasteNo: string;
    chemicalName: string;
    quantity: string;
    unit: string;
    status: WasteStatus;
    generationDate: Date;
  }>;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function parsePositiveQuantity(value: string, label: string): string {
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

function parseDelta(value: string): string {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d{1,3})?$/.test(trimmed)) {
    throw new BusinessError("调整数量必须是最多三位小数的数字");
  }
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new BusinessError("调整数量不能为 0");
  }
  return amount.toFixed(3);
}

function nextStatusAfterAdjust(
  current: BatchStatus,
  newBalance: number,
  expiryDate: Date,
): BatchStatus {
  if (newBalance <= 0) {
    return current === BatchStatus.EXPIRED_LOCKED
      ? BatchStatus.EXPIRED_LOCKED
      : BatchStatus.EXHAUSTED;
  }
  if (isExpired(expiryDate)) {
    return BatchStatus.EXPIRED_LOCKED;
  }
  if (
    current === BatchStatus.EXHAUSTED ||
    current === BatchStatus.EXPIRED_LOCKED
  ) {
    return BatchStatus.IN_STOCK;
  }
  return current;
}

export async function listBatches(
  filters: BatchListFilters,
): Promise<BatchListResult> {
  const where: Prisma.BatchWhereInput = {};
  if (filters.batchNo) {
    where.batchNo = { contains: filters.batchNo, mode: "insensitive" };
  }
  if (filters.status) {
    where.status = filters.status;
  }
  if (filters.chemicalQuery) {
    where.chemical = {
      OR: [
        { name: { contains: filters.chemicalQuery, mode: "insensitive" } },
        { code: { contains: filters.chemicalQuery, mode: "insensitive" } },
      ],
    };
  }
  const batches = await prisma.batch.findMany({
    where,
    orderBy: [{ expiryDate: "asc" }, { batchNo: "asc" }],
    select: {
      id: true,
      batchNo: true,
      chemicalId: true,
      availableQuantity: true,
      initialQuantity: true,
      unit: true,
      storageLocation: true,
      expiryDate: true,
      status: true,
      chemical: {
        select: {
          code: true,
          name: true,
          hazardLevel: true,
          nearExpiryDays: true,
          criticalExpiryDays: true,
        },
      },
    },
  });

  const today = new Date();
  const items: BatchListItem[] = batches.map((batch) => {
    const remainingDays = getRemainingDays(
      { expiryDate: batch.expiryDate },
      today,
    );
    return {
      id: batch.id,
      batchNo: batch.batchNo,
      chemicalId: batch.chemicalId,
      chemicalCode: batch.chemical.code,
      chemicalName: batch.chemical.name,
      hazardLevel: batch.chemical.hazardLevel,
      availableQuantity: batch.availableQuantity.toFixed(3),
      initialQuantity: batch.initialQuantity.toFixed(3),
      unit: batch.unit,
      storageLocation: batch.storageLocation,
      expiryDate: batch.expiryDate,
      remainingDays,
      status: batch.status,
      warningLevel: getWarningLevel(
        { expiryDate: batch.expiryDate },
        {
          nearExpiryDays: batch.chemical.nearExpiryDays,
          criticalExpiryDays: batch.chemical.criticalExpiryDays,
        },
        today,
      ),
    };
  });

  const filtered = filters.warningLevel
    ? items.filter(
        (item) => item.warningLevel === filters.warningLevel,
      )
    : items;

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
  const page = Math.min(Math.max(filters.page, 1), totalPages);
  const start = (page - 1) * filters.pageSize;

  return {
    items: filtered.slice(start, start + filters.pageSize),
    total,
    page,
    pageSize: filters.pageSize,
    totalPages,
  };
}

export async function getBatchDetail(
  id: string,
): Promise<BatchDetail | null> {
  const batch = await prisma.batch.findUnique({
    where: { id },
    select: {
      id: true,
      batchNo: true,
      chemicalId: true,
      productionDate: true,
      expiryDate: true,
      inboundDate: true,
      initialQuantity: true,
      availableQuantity: true,
      unit: true,
      supplier: true,
      storageLocation: true,
      status: true,
      remark: true,
      chemical: {
        select: {
          code: true,
          name: true,
          hazardLevel: true,
          enabled: true,
          nearExpiryDays: true,
          criticalExpiryDays: true,
        },
      },
      keeper: { select: { name: true, username: true } },
      inventoryTransactions: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          type: true,
          quantity: true,
          balanceAfter: true,
          refType: true,
          refId: true,
          remark: true,
          createdAt: true,
          operator: { select: { name: true } },
        },
      },
      requisitions: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          requisitionNo: true,
          quantity: true,
          unit: true,
          status: true,
          createdAt: true,
          applicant: { select: { name: true } },
        },
      },
      wasteRecords: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          wasteNo: true,
          chemicalName: true,
          quantity: true,
          unit: true,
          status: true,
          generationDate: true,
        },
      },
    },
  });
  if (!batch) {
    return null;
  }

  const today = new Date();
  const remainingDays = getRemainingDays(
    { expiryDate: batch.expiryDate },
    today,
  );
  return {
    id: batch.id,
    batchNo: batch.batchNo,
    chemicalId: batch.chemicalId,
    chemicalCode: batch.chemical.code,
    chemicalName: batch.chemical.name,
    chemicalHazardLevel: batch.chemical.hazardLevel,
    chemicalEnabled: batch.chemical.enabled,
    productionDate: batch.productionDate,
    expiryDate: batch.expiryDate,
    inboundDate: batch.inboundDate,
    initialQuantity: batch.initialQuantity.toFixed(3),
    availableQuantity: batch.availableQuantity.toFixed(3),
    unit: batch.unit,
    supplier: batch.supplier,
    storageLocation: batch.storageLocation,
    status: batch.status,
    remark: batch.remark,
    remainingDays,
    warningLevel: getWarningLevel(
      { expiryDate: batch.expiryDate },
      {
        nearExpiryDays: batch.chemical.nearExpiryDays,
        criticalExpiryDays: batch.chemical.criticalExpiryDays,
      },
      today,
    ),
    keeper: batch.keeper,
    transactions: batch.inventoryTransactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      quantity: transaction.quantity.toFixed(3),
      balanceAfter: transaction.balanceAfter.toFixed(3),
      refType: transaction.refType,
      refId: transaction.refId,
      remark: transaction.remark,
      createdAt: transaction.createdAt,
      operatorName: transaction.operator.name,
    })),
    requisitions: batch.requisitions.map((requisition) => ({
      id: requisition.id,
      requisitionNo: requisition.requisitionNo,
      quantity: requisition.quantity.toFixed(3),
      unit: requisition.unit,
      status: requisition.status,
      createdAt: requisition.createdAt,
      applicantName: requisition.applicant.name,
    })),
    wasteRecords: batch.wasteRecords.map((waste) => ({
      id: waste.id,
      wasteNo: waste.wasteNo,
      chemicalName: waste.chemicalName,
      quantity: waste.quantity.toFixed(3),
      unit: waste.unit,
      status: waste.status,
      generationDate: waste.generationDate,
    })),
  };
}

export async function getKeeperOptions(): Promise<KeeperOption[]> {
  const users = await prisma.user.findMany({
    where: { status: UserStatus.ACTIVE },
    orderBy: { name: "asc" },
    select: { id: true, name: true, username: true, role: true },
  });
  return users.map((user) => ({
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
  }));
}

export async function inboundBatch(input: {
  actor: ServiceActor;
  chemicalId: string;
  batchNo: string;
  productionDate?: Date | null;
  expiryDate: Date;
  initialQuantity: string;
  supplier?: string | null;
  storageLocation?: string | null;
  keeperId: string;
  remark?: string | null;
  ip: string;
}): Promise<{ id: string; batchNo: string }> {
  if (!(await hasPermission(input.actor, PERMISSIONS.BATCH_INBOUND))) {
    throw new BusinessError("当前账号没有批次入库权限");
  }
  const chemical = await prisma.chemical.findUnique({
    where: { id: input.chemicalId },
    select: {
      id: true,
      code: true,
      name: true,
      unit: true,
      enabled: true,
      nearExpiryDays: true,
      criticalExpiryDays: true,
    },
  });
  if (!chemical || !chemical.enabled) {
    throw new BusinessError("化学品不存在或已停用");
  }

  const keeper = await prisma.user.findUnique({
    where: { id: input.keeperId },
    select: { id: true, status: true },
  });
  if (!keeper || keeper.status !== UserStatus.ACTIVE) {
    throw new BusinessError("保管人不存在或已停用");
  }

  const batchNo = input.batchNo.trim();
  if (!batchNo) {
    throw new BusinessError("批次号不能为空");
  }
  const quantity = parsePositiveQuantity(input.initialQuantity, "入库数量");
  if (input.productionDate && !isAfter(input.expiryDate, input.productionDate)) {
    throw new BusinessError("有效期必须晚于生产日期");
  }
  if (isExpired(input.expiryDate)) {
    throw new BusinessError("有效期不能早于今天");
  }

  const duplicate = await prisma.batch.findUnique({
    where: {
      chemicalId_batchNo: {
        chemicalId: chemical.id,
        batchNo,
      },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new BusinessError("该化学品下批次号已存在");
  }

  const remainingDays = getRemainingDays(
    { expiryDate: input.expiryDate },
    new Date(),
  );
  const warningLevel = getWarningLevel(
    { expiryDate: input.expiryDate },
    {
      nearExpiryDays: chemical.nearExpiryDays,
      criticalExpiryDays: chemical.criticalExpiryDays,
    },
    new Date(),
  );

  try {
    const batch = await prisma.$transaction(async (tx) => {
      const created = await tx.batch.create({
        data: {
          batchNo,
          chemicalId: chemical.id,
          productionDate: input.productionDate ?? null,
          expiryDate: input.expiryDate,
          inboundDate: new Date(),
          initialQuantity: quantity,
          availableQuantity: quantity,
          unit: chemical.unit,
          supplier: input.supplier?.trim() || null,
          storageLocation: input.storageLocation?.trim() || null,
          keeperId: keeper.id,
          status: BatchStatus.IN_STOCK,
          remark: input.remark?.trim() || null,
        },
        select: { id: true, batchNo: true },
      });

      await tx.inventoryTransaction.create({
        data: {
          batchId: created.id,
          type: InventoryTxType.INBOUND,
          quantity,
          balanceAfter: quantity,
          refType: "BATCH_INBOUND",
          refId: created.id,
          operatorId: input.actor.id,
          remark: "批次入库",
        },
      });

      if (warningLevel !== "NORMAL") {
        await tx.alert.create({
          data: {
            batchId: created.id,
            level: warningLevel,
            message:
              warningLevel === WarningLevel.L2
                ? `批次将在 ${Math.max(remainingDays, 0)} 天内过期，请尽快处理`
                : `批次将在 ${remainingDays} 天后过期，请关注使用计划`,
            detectedAt: new Date(),
          },
        });
      }

      await writeAudit(tx, {
        userId: input.actor.id,
        userName: input.actor.name,
        role: input.actor.role,
        module: "Batch",
        action: AUDIT_ACTIONS.BATCH_INBOUND,
        targetType: "Batch",
        targetId: created.id,
        detail: {
          batchNo: created.batchNo,
          chemical: chemical.name,
          quantity,
          unit: chemical.unit,
          expiryDate: input.expiryDate.toISOString(),
          keeperId: keeper.id,
        },
        ip: input.ip,
      });

      return created;
    });
    return batch;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new BusinessError("该化学品下批次号已存在");
    }
    throw error;
  }
}

export async function adjustBatchStock(input: {
  actor: ServiceActor;
  batchId: string;
  delta: string;
  reason: string;
  ip: string;
}): Promise<void> {
  if (input.actor.role !== Role.ADMIN) {
    throw new BusinessError("仅管理员可以调整库存");
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new BusinessError("请填写库存调整原因");
  }
  const delta = parseDelta(input.delta);

  const batch = await prisma.batch.findUnique({
    where: { id: input.batchId },
    select: {
      id: true,
      batchNo: true,
      availableQuantity: true,
      initialQuantity: true,
      unit: true,
      status: true,
      expiryDate: true,
    },
  });
  if (!batch) {
    throw new BusinessError("批次不存在");
  }
  if (batch.status === BatchStatus.DISPOSED) {
    throw new BusinessError("已处置批次不能调整库存");
  }

  const before = Number(batch.availableQuantity);
  const after = before + Number(delta);
  if (after < 0) {
    throw new BusinessError("调整后可用量不能小于 0");
  }
  const nextStatus = nextStatusAfterAdjust(
    batch.status,
    after,
    batch.expiryDate,
  );
  if (nextStatus !== batch.status) {
    assertTransition("batch", batch.status, nextStatus);
  }

  await prisma.$transaction(async (tx) => {
    await tx.batch.update({
      where: { id: batch.id },
      data: {
        availableQuantity: after.toFixed(3),
        status: nextStatus,
      },
    });
    await tx.inventoryTransaction.create({
      data: {
        batchId: batch.id,
        type: InventoryTxType.ADJUST,
        quantity: delta,
        balanceAfter: after.toFixed(3),
        refType: "MANUAL_ADJUST",
        refId: batch.id,
        operatorId: input.actor.id,
        remark: reason,
      },
    });
    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Batch",
      action: AUDIT_ACTIONS.BATCH_ADJUST,
      targetType: "Batch",
      targetId: batch.id,
      detail: {
        batchNo: batch.batchNo,
        before: before.toFixed(3),
        delta,
        after: after.toFixed(3),
        reason,
        unit: batch.unit,
      },
      ip: input.ip,
    });
  });
}
