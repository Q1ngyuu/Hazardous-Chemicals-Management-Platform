import {
  endOfMonth,
  startOfMonth,
} from "date-fns";

import {
  ApprovalAction,
  BatchStatus,
  InventoryTxType,
  RequisitionStatus,
  Role,
  type Prisma,
} from "@/generated/prisma/client";
import { buildAuditData } from "@/lib/audit";
import {
  assertRequisitionTransition,
  getBatchStatusAfterReturn,
  getNextRequisitionStatus,
  getStatusForCurrentStep,
} from "@/lib/domain/lifecycle";
import { resolveQuota } from "@/lib/domain/quota";
import { getRemainingDays } from "@/lib/domain/warning";
import { prisma } from "@/lib/prisma";
import {
  canApproveStep,
  hasPermission,
  parseApproverRoles,
  PERMISSIONS,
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

async function generateRequisitionNo(
  tx: Prisma.TransactionClient,
  now: Date,
): Promise<string> {
  const prefix = `RQ-${getShanghaiDateStamp(now)}-`;
  const existing = await tx.requisition.findMany({
    where: { requisitionNo: { startsWith: prefix } },
    select: { requisitionNo: true },
  });
  const maxSequence = existing.reduce((max, item) => {
    const sequence = Number(item.requisitionNo.slice(prefix.length));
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

export async function createRequisition(input: {
  actor: ServiceActor;
  batchId: string;
  quantity: string;
  purpose: string;
  projectName?: string | null;
  expectedReturnDate?: Date | null;
  ip: string;
}) {
  if (
    !(await hasPermission(input.actor, PERMISSIONS.REQUISITION_CREATE))
  ) {
    throw new BusinessError("当前账号没有领用申请权限");
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const now = new Date();
          const batch = await tx.batch.findUnique({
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

          const chemical = await tx.chemical.findUnique({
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
            throw new BusinessError("该批次已锁定或不可领用");
          }
          if (isExpired(batch.expiryDate)) {
            throw new BusinessError("该批次已过期，禁止新建领用");
          }

          const quantity = parseDecimal3(input.quantity, "领用数量");
          if (Number(quantity) > Number(batch.availableQuantity)) {
            throw new BusinessError(
              `批次可用库存不足，当前可用 ${batch.availableQuantity.toFixed(3)} ${chemical.unit}`,
            );
          }

          const purpose = input.purpose.trim();
          if (!purpose) {
            throw new BusinessError("请填写领用用途");
          }

          const rule = await tx.approvalRule.findUnique({
            where: { hazardLevel: chemical.hazardLevel },
            select: { approverRoles: true, enabled: true },
          });
          if (!rule?.enabled) {
            throw new BusinessError("该危化品等级尚未配置启用中的审批链");
          }
          const chain = parseApproverRoles(rule.approverRoles);
          if (chain.length === 0) {
            throw new BusinessError("该危化品等级尚未配置审批链");
          }

          const quotaRule = await tx.quotaRule.findUnique({
            where: {
              hazardLevel_role: {
                hazardLevel: chemical.hazardLevel,
                role: input.actor.role,
              },
            },
            select: { maxPerRequest: true, maxPerMonth: true },
          });
          const quota = resolveQuota(chemical.hazardLevel, quotaRule);
          if (Number(quantity) > quota.maxPerRequest) {
            throw new BusinessError(
              quota.isDefault
                ? `未配置额度规则，按默认单次额度 ${quota.maxPerRequest.toFixed(3)} ${chemical.unit} 校验，本次申请超限`
                : `超过该等级的单次领用额度（上限 ${quota.maxPerRequest.toFixed(3)} ${chemical.unit}）`,
            );
          }

          // 本月本人同危险等级、非 REJECTED/CANCELLED 的申请数量之和。
          const monthly = await tx.requisition.aggregate({
            _sum: { quantity: true },
            where: {
              applicantId: input.actor.id,
              createdAt: {
                gte: startOfMonth(now),
                lte: endOfMonth(now),
              },
              status: {
                notIn: [
                  RequisitionStatus.REJECTED,
                  RequisitionStatus.CANCELLED,
                ],
              },
              chemical: { hazardLevel: chemical.hazardLevel },
            },
          });

          const usedThisMonth = Number(monthly._sum.quantity ?? 0);
          if (usedThisMonth + Number(quantity) > quota.maxPerMonth) {
            throw new BusinessError(
              quota.isDefault
                ? `未配置额度规则，按默认月度额度 ${quota.maxPerMonth.toFixed(3)} ${chemical.unit} 校验，本月已用 ${usedThisMonth.toFixed(3)}，本次申请超限`
                : `超过该等级的月度领用额度（本月已用 ${usedThisMonth.toFixed(3)}，上限 ${quota.maxPerMonth.toFixed(3)} ${chemical.unit}）`,
            );
          }

          const status = getStatusForCurrentStep(chain, 1);
          const requisitionNo = await generateRequisitionNo(tx, now);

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
                  quotaIsDefault: quota.isDefault,
                  maxPerRequest: quota.maxPerRequest,
                  maxPerMonth: quota.maxPerMonth,
                  usedThisMonth,
                },
              },
              input.ip,
            ),
          });

          return requisition;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isRetryableTransactionError(error) && attempt < 4) {
        continue;
      }
      if (isRetryableTransactionError(error)) {
        throw new BusinessError("申请号生成冲突，请稍后重试");
      }
      throw error;
    }
  }

  throw new BusinessError("申请提交失败，请稍后重试");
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
  if (requisition.applicantId !== input.actor.id) {
    throw new BusinessError("只能撤回自己的领用申请");
  }
  if (
    requisition.status !== RequisitionStatus.PENDING_TEACHER &&
    requisition.status !== RequisitionStatus.PENDING_SAFETY &&
    requisition.status !== RequisitionStatus.PENDING_ADMIN
  ) {
    throw new BusinessError("只能撤回待审批状态的领用申请");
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
          action: "撤回领用申请",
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
      applicantId: true,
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
    requisition.status !== RequisitionStatus.PENDING_SAFETY &&
    requisition.status !== RequisitionStatus.PENDING_ADMIN
  ) {
    throw new BusinessError("该申请当前不在审批中");
  }
  if (requisition.applicantId === input.actor.id) {
    throw new BusinessError("审批人不能审批自己提交的申请");
  }

  const rule = await prisma.approvalRule.findUnique({
    where: { hazardLevel: requisition.chemical.hazardLevel },
    select: { approverRoles: true, enabled: true },
  });
  if (!rule || !rule.enabled) {
    throw new BusinessError("该危化品等级尚未配置启用中的审批链");
  }

  const chain = parseApproverRoles(rule.approverRoles);
  const expectedStatus = getStatusForCurrentStep(
    chain,
    requisition.currentStep,
  );
  if (expectedStatus !== requisition.status) {
    throw new BusinessError("申请状态与当前审批步骤不匹配");
  }

  if (!(await canApproveStep(rule, requisition.currentStep, input.actor))) {
    throw new BusinessError("当前账号无权审批该步骤");
  }

  const nextStatus = getNextRequisitionStatus(
    chain,
    requisition.currentStep,
    input.action,
  );
  assertRequisitionTransition(requisition.status, nextStatus);

  const comment = input.comment?.trim() || null;
  if (input.action === ApprovalAction.REJECT && !comment) {
    throw new BusinessError("驳回必须填写原因");
  }
  const rejectReason =
    input.action === ApprovalAction.REJECT ? comment : null;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.requisition.updateMany({
      where: {
        id: requisition.id,
        status: requisition.status,
        currentStep: requisition.currentStep,
      },
      data: {
        status: nextStatus,
        currentStep:
          input.action === ApprovalAction.APPROVE
            ? requisition.currentStep + 1
            : requisition.currentStep,
        rejectReason,
      },
    });
    if (updated.count !== 1) {
      throw new BusinessError(
        "该申请已被其他审批人处理或状态已变化，请刷新后重试",
      );
    }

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
  const canIssueAsSafety =
    input.actor.role === Role.SAFETY_OFFICER &&
    (await hasPermission(input.actor, PERMISSIONS.APPROVAL_SAFETY));

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const requisition = await tx.requisition.findUnique({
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
          if (
            requisition.applicantId !== input.actor.id &&
            input.actor.role !== Role.ADMIN &&
            !canIssueAsSafety
          ) {
            throw new BusinessError("当前账号无权确认该申请的领用");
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

          const quantity = Number(requisition.quantity);
          const availableAfter = Number(batch.availableQuantity) - quantity;
          const nextBatchStatus =
            availableAfter <= 0
              ? BatchStatus.EXHAUSTED
              : BatchStatus.IN_STOCK;

          const requisitionUpdated = await tx.requisition.updateMany({
            where: {
              id: requisition.id,
              status: RequisitionStatus.APPROVED,
            },
            data: {
              status: RequisitionStatus.ISSUED,
              issuedAt: new Date(),
            },
          });
          if (requisitionUpdated.count !== 1) {
            throw new BusinessError(
              "该申请已被其他操作处理，请刷新后重试",
            );
          }

          const batchUpdated = await tx.batch.updateMany({
            where: {
              id: batch.id,
              status: BatchStatus.IN_STOCK,
              availableQuantity: { gte: requisition.quantity },
            },
            data: {
              availableQuantity: availableAfter.toFixed(3),
              status: nextBatchStatus,
            },
          });
          if (batchUpdated.count !== 1) {
            throw new BusinessError(
              "批次库存或状态已变化，请刷新后重试",
            );
          }

          await tx.inventoryTransaction.create({
            data: {
              batchId: batch.id,
              type: InventoryTxType.REQUISITION_OUT,
              quantity: (-quantity).toFixed(3),
              balanceAfter: availableAfter.toFixed(3),
              refType: "REQUISITION",
              refId: requisition.id,
              operatorId: input.actor.id,
              remark: "确认领用出库",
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

  throw new BusinessError("确认领用失败，请稍后重试");
}

export async function registerUsage(input: {
  actor: ServiceActor;
  requisitionId: string;
  usedQuantity: string;
  usageDate: Date;
  remark?: string | null;
  ip: string;
}) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const requisition = await tx.requisition.findUnique({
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
          if (
            requisition.applicantId !== input.actor.id &&
            input.actor.role !== Role.ADMIN &&
            input.actor.role !== Role.SAFETY_OFFICER
          ) {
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
          const quantity = Number(requisition.quantity);
          if (Number(usedQuantity) > quantity) {
            throw new BusinessError("实际使用量不能超过申请数量");
          }
          const returnedQuantity = (quantity - Number(usedQuantity)).toFixed(
            3,
          );
          const remark = input.remark?.trim() || null;
          if (Number(usedQuantity) === 0 && !remark) {
            throw new BusinessError(
              "实际用量为 0 时必须填写整单退回原因",
            );
          }

          assertRequisitionTransition(
            requisition.status,
            RequisitionStatus.USED,
          );

          const requisitionUpdated = await tx.requisition.updateMany({
            where: {
              id: requisition.id,
              status: RequisitionStatus.ISSUED,
            },
            data: {
              status: RequisitionStatus.USED,
              usedAt: new Date(),
            },
          });
          if (requisitionUpdated.count !== 1) {
            throw new BusinessError(
              "该申请已登记使用或状态已变化，请刷新后重试",
            );
          }

          const usage = await tx.usageRecord.create({
            data: {
              requisitionId: requisition.id,
              usedQuantity,
              returnedQuantity,
              usageDate: input.usageDate,
              operatorId: input.actor.id,
              remark,
            },
            select: { id: true },
          });

          if (Number(returnedQuantity) > 0) {
            const { batch } = requisition;
            if (batch.status === BatchStatus.DISPOSED) {
              throw new BusinessError("批次已处置，不能回库");
            }

            const availableAfter =
              Number(batch.availableQuantity) + Number(returnedQuantity);
            const nextBatchStatus = getBatchStatusAfterReturn(
              batch.status,
              isExpired(batch.expiryDate),
            );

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
                  remark,
                },
              },
              input.ip,
            ),
          });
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

  throw new BusinessError("使用登记失败，请稍后重试");
}
