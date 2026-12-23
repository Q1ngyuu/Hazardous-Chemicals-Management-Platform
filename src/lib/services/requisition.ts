import { randomUUID } from "node:crypto";

import {
  endOfMonth,
  format,
  startOfMonth,
} from "date-fns";

import {
  ApprovalAction,
  BatchStatus,
  InventoryTxType,
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";
import { buildAuditData } from "@/lib/audit";
import {
  assertRequisitionTransition,
  getNextRequisitionStatus,
  getStatusForCurrentStep,
  canTransitionRequisition,
} from "@/lib/domain/lifecycle";
import { getRemainingDays } from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import {
  canApproveStep,
  canRequisition,
  getApprovalChain,
  parseApproverRoles,
} from "@/lib/rbac";
import { BusinessError } from "@/lib/services/business-error";

export { BusinessError } from "@/lib/services/business-error";

export type ServiceActor = {
  id: string;
  name: string;
  role: Role;
};

function parseDecimal3(
  value: string,
  label: string,
  options: { allowZero?: boolean } = {},
): string {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) {
    throw new BusinessError(`${label}必须是最多三位小数的非负数`);
  }

  const amount = Number(trimmed);
  if (
    !Number.isFinite(amount) ||
    (!options.allowZero && amount <= 0)
  ) {
    throw new BusinessError(`${label}必须大于 0`);
  }

  return amount.toFixed(3);
}

function isExpired(expiryDate: Date): boolean {
  return getRemainingDays({ expiryDate }, new Date()) < 0;
}

export async function createRequisition(input: {
  actor: ServiceActor;
  batchId: string;
  quantity: string;
  purpose: string;
  projectName?: string | null;
  expectedReturnDate?: Date | null;
  ip: string;
}) {
  const batch = await prisma.batch.findUnique({
    where: { id: input.batchId },
    select: {
      id: true,
      batchNo: true,
      chemicalId: true,
      expiryDate: true,
      availableQuantity: true,
      status: true,
    },
  });
  if (!batch) {
    throw new BusinessError("批次不存在");
  }

  const chemical = await prisma.chemical.findUnique({
    where: { id: batch.chemicalId },
    select: {
      id: true,
      name: true,
      enabled: true,
      hazardLevel: true,
      unit: true,
    },
  });
  if (!chemical || !chemical.enabled) {
    throw new BusinessError("化学品不存在或已停用");
  }
  if (batch.status !== BatchStatus.IN_STOCK) {
    throw new BusinessError("批次当前不可领用");
  }
  if (isExpired(batch.expiryDate)) {
    throw new BusinessError("批次已过期，禁止新建领用");
  }

  const quantity = parseDecimal3(input.quantity, "领用数量");
  if (Number(quantity) > Number(batch.availableQuantity)) {
    throw new BusinessError("批次可用库存不足");
  }

  if (!(await canRequisition(input.actor, chemical))) {
    throw new BusinessError("当前账号不满足该化学品的领用条件");
  }

  const quota = await prisma.quotaRule.findUnique({
    where: {
      hazardLevel_role: {
        hazardLevel: chemical.hazardLevel,
        role: input.actor.role,
      },
    },
    select: { maxPerRequest: true, maxPerMonth: true },
  });
  if (!quota) {
    throw new BusinessError("未配置该等级的领用额度规则");
  }

  const monthly = await prisma.requisition.aggregate({
    _sum: { quantity: true },
    where: {
      applicantId: input.actor.id,
      createdAt: {
        gte: startOfMonth(new Date()),
        lte: endOfMonth(new Date()),
      },
      status: {
        in: [
          RequisitionStatus.PENDING_TEACHER,
          RequisitionStatus.PENDING_SAFETY,
          RequisitionStatus.APPROVED,
          RequisitionStatus.ISSUED,
          RequisitionStatus.USED,
        ],
      },
      chemical: { hazardLevel: chemical.hazardLevel },
    },
  });

  const usedThisMonth = Number(monthly._sum.quantity ?? 0);
  if (Number(quantity) > Number(quota.maxPerRequest)) {
    throw new BusinessError("超过该等级的单次领用额度");
  }
  if (usedThisMonth + Number(quantity) > Number(quota.maxPerMonth)) {
    throw new BusinessError("超过该等级的月度领用额度");
  }

  const chain = await getApprovalChain(chemical.hazardLevel);
  if (chain.length === 0) {
    throw new BusinessError("该危化品等级尚未配置审批链");
  }

  const status = getStatusForCurrentStep(chain, 1);
  const purpose = input.purpose.trim();
  if (!purpose) {
    throw new BusinessError("请填写领用用途");
  }

  const requisitionNo = `RQ-${format(new Date(), "yyyyMMddHHmmss")}-${randomUUID()
    .slice(0, 6)
    .toUpperCase()}`;

  return prisma.$transaction(async (tx) => {
    const requisition = await tx.requisition.create({
      data: {
        requisitionNo,
        applicantId: input.actor.id,
        chemicalId: chemical.id,
        batchId: batch.id,
        quantity,
        unit: chemical.unit,
        purpose,
        projectName: input.projectName?.trim() || null,
        expectedReturnDate: input.expectedReturnDate ?? null,
        status,
        currentStep: 1,
      },
      select: { id: true, requisitionNo: true, status: true },
    });

    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor: input.actor,
          module: "Requisition",
          action: "提交领用申请",
          targetType: "Requisition",
          targetId: requisition.id,
          detail: {
            requisitionNo: requisition.requisitionNo,
            chemical: chemical.name,
            batchNo: batch.batchNo,
            quantity,
            unit: chemical.unit,
            initialStatus: status,
          },
        },
        input.ip,
      ),
    });

    return requisition;
  });
}

export async function cancelRequisition(input: {
  actor: ServiceActor;
  requisitionId: string;
  ip: string;
}) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: input.requisitionId },
    select: {
      id: true,
      requisitionNo: true,
      applicantId: true,
      status: true,
    },
  });
  if (!requisition) {
    throw new BusinessError("领用申请不存在");
  }
  if (
    requisition.applicantId !== input.actor.id &&
    input.actor.role !== Role.ADMIN
  ) {
    throw new BusinessError("只能取消自己的领用申请");
  }
  if (!canTransitionRequisition(requisition.status, RequisitionStatus.CANCELLED)) {
    throw new BusinessError("当前状态不能取消");
  }

  await prisma.$transaction(async (tx) => {
    await tx.requisition.update({
      where: { id: requisition.id },
      data: { status: RequisitionStatus.CANCELLED },
    });
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor: input.actor,
          module: "Requisition",
          action: "取消领用申请",
          targetType: "Requisition",
          targetId: requisition.id,
          detail: { requisitionNo: requisition.requisitionNo },
        },
        input.ip,
      ),
    });
  });
}

export async function processApproval(input: {
  actor: ServiceActor;
  requisitionId: string;
  action: ApprovalAction;
  comment?: string | null;
  ip: string;
}) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: input.requisitionId },
    select: {
      id: true,
      requisitionNo: true,
      status: true,
      currentStep: true,
      chemical: {
        select: { name: true, hazardLevel: true },
      },
    },
  });
  if (!requisition) {
    throw new BusinessError("领用申请不存在");
  }
  if (
    requisition.status !== RequisitionStatus.PENDING_TEACHER &&
    requisition.status !== RequisitionStatus.PENDING_SAFETY
  ) {
    throw new BusinessError("该申请当前不在审批中");
  }

  const rule = await prisma.approvalRule.findUnique({
    where: { hazardLevel: requisition.chemical.hazardLevel },
    select: { approverRoles: true, enabled: true },
  });
  if (!rule || !rule.enabled) {
    throw new BusinessError("该危化品等级尚未配置启用中的审批链");
  }

  if (!(await canApproveStep(rule, requisition.currentStep, input.actor))) {
    throw new BusinessError("当前账号无权审批该步骤");
  }

  const chain = parseApproverRoles(rule.approverRoles);
  const nextStatus = getNextRequisitionStatus(
    chain,
    requisition.currentStep,
    input.action,
  );
  assertRequisitionTransition(requisition.status, nextStatus);

  const comment = input.comment?.trim() || null;
  const rejectReason =
    input.action === ApprovalAction.REJECT
      ? comment || "审批驳回"
      : null;

  await prisma.$transaction(async (tx) => {
    await tx.approvalRecord.create({
      data: {
        requisitionId: requisition.id,
        step: requisition.currentStep,
        approverRole: input.actor.role,
        approverId: input.actor.id,
        action: input.action,
        comment,
      },
    });

    await tx.requisition.update({
      where: { id: requisition.id },
      data: {
        status: nextStatus,
        currentStep:
          input.action === ApprovalAction.APPROVE
            ? requisition.currentStep + 1
            : requisition.currentStep,
        rejectReason,
      },
    });

    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor: input.actor,
          module: "Approval",
          action:
            input.action === ApprovalAction.APPROVE
              ? "审批通过"
              : "审批驳回",
          targetType: "Requisition",
          targetId: requisition.id,
          detail: {
            requisitionNo: requisition.requisitionNo,
            step: requisition.currentStep,
            action: input.action,
            comment,
            nextStatus,
          },
        },
        input.ip,
      ),
    });
  });
}

export async function issueRequisition(input: {
  actor: ServiceActor;
  requisitionId: string;
  ip: string;
}) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: input.requisitionId },
    select: {
      id: true,
      requisitionNo: true,
      quantity: true,
      unit: true,
      status: true,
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
  if (!requisition) {
    throw new BusinessError("领用申请不存在");
  }
  if (requisition.status !== RequisitionStatus.APPROVED) {
    throw new BusinessError("只有已通过待领用的申请才能确认领用");
  }
  const { batch } = requisition;
  if (batch.status !== BatchStatus.IN_STOCK) {
    throw new BusinessError("批次当前不可出库");
  }
  if (isExpired(batch.expiryDate)) {
    throw new BusinessError("批次已过期，禁止出库");
  }
  if (Number(requisition.quantity) > Number(batch.availableQuantity)) {
    throw new BusinessError("批次可用库存不足，无法出库");
  }

  assertRequisitionTransition(
    requisition.status,
    RequisitionStatus.ISSUED,
  );

  const availableAfter =
    Number(batch.availableQuantity) - Number(requisition.quantity);
  const nextBatchStatus =
    availableAfter <= 0 ? BatchStatus.EXHAUSTED : BatchStatus.IN_STOCK;

  await prisma.$transaction(async (tx) => {
    await tx.batch.update({
      where: { id: batch.id },
      data: {
        availableQuantity: availableAfter.toFixed(3),
        status: nextBatchStatus,
      },
    });

    await tx.inventoryTransaction.create({
      data: {
        batchId: batch.id,
        type: InventoryTxType.REQUISITION_OUT,
        quantity: (-Number(requisition.quantity)).toFixed(3),
        balanceAfter: availableAfter.toFixed(3),
        refType: "REQUISITION",
        refId: requisition.id,
        operatorId: input.actor.id,
        remark: "确认领用出库",
      },
    });

    await tx.requisition.update({
      where: { id: requisition.id },
      data: {
        status: RequisitionStatus.ISSUED,
        issuedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor: input.actor,
          module: "Requisition",
          action: "确认领用出库",
          targetType: "Requisition",
          targetId: requisition.id,
          detail: {
            requisitionNo: requisition.requisitionNo,
            batchNo: batch.batchNo,
            quantity: requisition.quantity.toString(),
            unit: requisition.unit,
            balanceAfter: availableAfter.toFixed(3),
          },
        },
        input.ip,
      ),
    });
  });
}

export async function registerUsage(input: {
  actor: ServiceActor;
  requisitionId: string;
  usedQuantity: string;
  returnedQuantity: string;
  usageDate: Date;
  remark?: string | null;
  ip: string;
}) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: input.requisitionId },
    select: {
      id: true,
      requisitionNo: true,
      applicantId: true,
      quantity: true,
      unit: true,
      status: true,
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
  if (!requisition) {
    throw new BusinessError("领用申请不存在");
  }
  if (requisition.applicantId !== input.actor.id) {
    throw new BusinessError("只能登记自己的使用记录");
  }
  if (requisition.status !== RequisitionStatus.ISSUED) {
    throw new BusinessError("只有已领用待使用的申请才能登记使用");
  }

  const usedQuantity = parseDecimal3(
    input.usedQuantity,
    "实际使用量",
    { allowZero: true },
  );
  const returnedQuantity = parseDecimal3(
    input.returnedQuantity,
    "回库数量",
    { allowZero: true },
  );
  const total = Number(usedQuantity) + Number(returnedQuantity);
  if (total <= 0) {
    throw new BusinessError("使用量与回库量不能同时为 0");
  }
  if (total > Number(requisition.quantity)) {
    throw new BusinessError("使用量与回库量之和不能超过领用量");
  }
  if (
    Number(returnedQuantity) > 0 &&
    requisition.batch.status === BatchStatus.DISPOSED
  ) {
    throw new BusinessError("批次已处置，不能回库");
  }

  assertRequisitionTransition(
    requisition.status,
    RequisitionStatus.USED,
  );

  await prisma.$transaction(async (tx) => {
    const usage = await tx.usageRecord.create({
      data: {
        requisitionId: requisition.id,
        usedQuantity,
        returnedQuantity,
        usageDate: input.usageDate,
        operatorId: input.actor.id,
        remark: input.remark?.trim() || null,
      },
      select: { id: true },
    });

    if (Number(returnedQuantity) > 0) {
      const availableAfter =
        Number(requisition.batch.availableQuantity) + Number(returnedQuantity);
      const expired = isExpired(requisition.batch.expiryDate);
      let nextBatchStatus = requisition.batch.status;
      if (expired) {
        nextBatchStatus = BatchStatus.EXPIRED_LOCKED;
      } else if (
        requisition.batch.status === BatchStatus.EXHAUSTED &&
        availableAfter > 0
      ) {
        nextBatchStatus = BatchStatus.IN_STOCK;
      }

      await tx.batch.update({
        where: { id: requisition.batch.id },
        data: {
          availableQuantity: availableAfter.toFixed(3),
          status: nextBatchStatus,
        },
      });

      await tx.inventoryTransaction.create({
        data: {
          batchId: requisition.batch.id,
          type: InventoryTxType.RETURN,
          quantity: returnedQuantity,
          balanceAfter: availableAfter.toFixed(3),
          refType: "USAGE",
          refId: usage.id,
          operatorId: input.actor.id,
          remark: "使用登记剩余量回库",
        },
      });
    }

    await tx.requisition.update({
      where: { id: requisition.id },
      data: {
        status: RequisitionStatus.USED,
        usedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor: input.actor,
          module: "Usage",
          action: "提交使用登记",
          targetType: "Requisition",
          targetId: requisition.id,
          detail: {
            requisitionNo: requisition.requisitionNo,
            usedQuantity,
            returnedQuantity,
            unit: requisition.unit,
          },
        },
        input.ip,
      ),
    });
  });
}
