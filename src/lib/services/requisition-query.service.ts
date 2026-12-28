import {
  ApprovalAction,
  BatchStatus,
  HazardLevel,
  InventoryTxType,
  RequisitionStatus,
  Role,
  WasteStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { resolveQuota } from "@/lib/domain/quota";
import { statusForApprovalRole } from "@/lib/domain/lifecycle";
import {
  getRemainingDays,
  getWarningLevel,
  type ComputedWarningLevel,
} from "@/lib/domain/warning";
import {
  HAZARD_LEVELS,
} from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import { canTransition } from "@/lib/domain/state-machine";
import { AUDIT_ACTIONS } from "@/lib/services/audit.service";
import { getMonthlyUsedByHazardLevel } from "@/lib/services/quota.service";
import {
  canApproveStep,
  canConfirmIssue,
  canRegisterUsage,
  parseApproverRoles,
} from "@/lib/rbac";

export type RequisitionViewer = {
  id: string;
  role: Role;
};

export type QuotaView = {
  maxPerRequest: string;
  maxPerMonth: string;
  usedThisMonth: string;
  remainingThisMonth: string;
  isDefault: boolean;
};

export type CreateBatchOption = {
  id: string;
  batchNo: string;
  availableQuantity: string;
  expiryDate: string;
  remainingDays: number;
  warningLevel: ComputedWarningLevel;
  storageLocation: string | null;
};

export type CreateChemicalOption = {
  id: string;
  code: string;
  name: string;
  category: string;
  hazardLevel: HazardLevel;
  unit: string;
  batches: CreateBatchOption[];
};

export type RequisitionCreateOptions = {
  chemicals: CreateChemicalOption[];
  quotas: Record<HazardLevel, QuotaView>;
};

export type RequisitionListItem = {
  id: string;
  requisitionNo: string;
  status: RequisitionStatus;
  currentStep: number;
  totalSteps: number;
  progress: string;
  currentApproverRole: Role | null;
  quantity: string;
  unit: string;
  purpose: string;
  createdAt: Date;
  applicantName: string;
  chemicalName: string;
  chemicalCode: string;
  chemicalHazardLevel: HazardLevel;
  batchNo: string;
};

export type ApprovalTodoItem = {
  id: string;
  requisitionNo: string;
  status: RequisitionStatus;
  currentStep: number;
  totalSteps: number;
  progress: string;
  currentApproverRole: Role;
  quantity: string;
  unit: string;
  purpose: string;
  createdAt: Date;
  applicantName: string;
  chemicalName: string;
  chemicalCode: string;
  chemicalHazardLevel: HazardLevel;
  batchNo: string;
};

export type RequisitionListResult = {
  items: RequisitionListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type RequisitionDetail = {
  canView: true;
  id: string;
  requisitionNo: string;
  status: RequisitionStatus;
  currentStep: number;
  totalSteps: number;
  progress: string;
  currentApproverRole: Role | null;
  quantity: string;
  unit: string;
  purpose: string;
  projectName: string | null;
  expectedReturnDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  issuedAt: Date | null;
  usedAt: Date | null;
  rejectReason: string | null;
  applicantId: string;
  applicantName: string;
  applicantUsername: string;
  chemicalId: string;
  chemicalCode: string;
  chemicalName: string;
  chemicalHazardLevel: HazardLevel;
  batchId: string;
  batchNo: string;
  batchExpiryDate: Date;
  batchStatus: BatchStatus;
  batchLocation: string | null;
  batchAvailableQuantity: string;
  batchWarningLevel: ComputedWarningLevel;
  approvals: Array<{
    id: string;
    step: number;
    approverRole: Role;
    approverName: string;
    action: ApprovalAction;
    comment: string | null;
    createdAt: Date;
  }>;
  usage: {
    usedQuantity: string;
    returnedQuantity: string;
    usageDate: Date;
    remark: string | null;
  } | null;
  wasteRecords: Array<{
    id: string;
    wasteNo: string;
    chemicalName: string;
    category: string;
    quantity: string;
    unit: string;
    status: WasteStatus;
    createdAt: Date;
  }>;
  inventoryTransactions: Array<{
    id: string;
    type: InventoryTxType;
    quantity: string;
    balanceAfter: string;
    refType: string | null;
    refId: string | null;
    remark: string | null;
    createdAt: Date;
  }>;
  auditLogs: Array<{
    id: string;
    module: string;
    action: string;
    userName: string;
    targetType: string | null;
    targetId: string | null;
    detail: Prisma.JsonValue | null;
    createdAt: Date;
  }>;
  canWithdraw: boolean;
  canIssue: boolean;
  canRegisterUsage: boolean;
};

export type RequisitionDetailResult =
  | { canView: false }
  | RequisitionDetail;

function progressFor(currentStep: number, totalSteps: number): string {
  if (totalSteps <= 0) {
    return "-";
  }
  return `${Math.min(currentStep, totalSteps)}/${totalSteps}`;
}

async function approvalChains(): Promise<Map<HazardLevel, Role[]>> {
  const rules = await prisma.approvalRule.findMany({
    select: { hazardLevel: true, approverRoles: true, enabled: true },
  });
  return new Map(
    rules.map((rule) => [
      rule.hazardLevel,
      rule.enabled ? parseApproverRoles(rule.approverRoles) : [],
    ]),
  );
}

export async function getRequisitionCreateOptions(
  actor: RequisitionViewer,
): Promise<RequisitionCreateOptions> {
  const now = new Date();
  const today = now;
  const [chemicals, usedByHazard, quotaRules] = await Promise.all([
    prisma.chemical.findMany({
      where: { enabled: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        category: true,
        hazardLevel: true,
        unit: true,
        nearExpiryDays: true,
        criticalExpiryDays: true,
        batches: {
          where: {
            status: BatchStatus.IN_STOCK,
            availableQuantity: { gt: 0 },
          },
          orderBy: { expiryDate: "asc" },
          select: {
            id: true,
            batchNo: true,
            availableQuantity: true,
            expiryDate: true,
            storageLocation: true,
          },
        },
      },
    }),
    getMonthlyUsedByHazardLevel(prisma, {
      applicantId: actor.id,
      now,
    }),
    prisma.quotaRule.findMany({
      where: { role: actor.role },
      select: {
        hazardLevel: true,
        maxPerRequest: true,
        maxPerMonth: true,
      },
    }),
  ]);

  const quotaRuleMap = new Map(
    quotaRules.map((rule) => [rule.hazardLevel, rule]),
  );
  const quotas = {} as Record<HazardLevel, QuotaView>;
  for (const level of HAZARD_LEVELS) {
    const resolved = resolveQuota(level, quotaRuleMap.get(level));
    const used = usedByHazard[level];
    quotas[level] = {
      maxPerRequest: resolved.maxPerRequest.toFixed(3),
      maxPerMonth: resolved.maxPerMonth.toFixed(3),
      usedThisMonth: used.toFixed(3),
      remainingThisMonth: Math.max(
        0,
        resolved.maxPerMonth - used,
      ).toFixed(3),
      isDefault: resolved.isDefault,
    };
  }

  return {
    chemicals: chemicals.map((chemical) => {
      const batches = chemical.batches
        .map((batch) => {
          const remainingDays = getRemainingDays(
            { expiryDate: batch.expiryDate },
            today,
          );
          return {
            id: batch.id,
            batchNo: batch.batchNo,
            availableQuantity: batch.availableQuantity.toFixed(3),
            expiryDate: batch.expiryDate.toISOString(),
            remainingDays,
            warningLevel: getWarningLevel(
              { expiryDate: batch.expiryDate },
              {
                nearExpiryDays: chemical.nearExpiryDays,
                criticalExpiryDays: chemical.criticalExpiryDays,
              },
              today,
            ),
            storageLocation: batch.storageLocation,
          };
        })
        .filter((batch) => batch.remainingDays >= 0);

      return {
        id: chemical.id,
        code: chemical.code,
        name: chemical.name,
        category: chemical.category,
        hazardLevel: chemical.hazardLevel,
        unit: chemical.unit,
        batches,
      };
    }),
    quotas,
  };
}

export async function listRequisitionsForViewer(input: {
  actor: RequisitionViewer;
  q: string;
  status: RequisitionStatus | "PENDING" | null;
  mine?: boolean;
  page: number;
  pageSize: number;
}): Promise<RequisitionListResult> {
  const chains = await approvalChains();
  const and: Prisma.RequisitionWhereInput[] = [];

  if (input.mine) {
    and.push({ applicantId: input.actor.id });
  }

  if (input.actor.role === Role.STUDENT) {
    and.push({ applicantId: input.actor.id });
  } else if (input.actor.role === Role.TEACHER) {
    const teacherHazards = HAZARD_LEVELS.filter((level) =>
      (chains.get(level) ?? []).includes(Role.TEACHER),
    );
    const visibility: Prisma.RequisitionWhereInput[] = [
      { applicantId: input.actor.id },
    ];
    if (teacherHazards.length > 0) {
      visibility.push({
        chemical: { hazardLevel: { in: teacherHazards } },
      });
    }
    and.push({ OR: visibility });
  }

  if (input.status === "PENDING") {
    and.push({
      status: {
        in: [
          RequisitionStatus.PENDING_TEACHER,
          RequisitionStatus.PENDING_SAFETY,
          RequisitionStatus.PENDING_ADMIN,
        ],
      },
    });
  } else if (input.status) {
    and.push({ status: input.status });
  }
  if (input.q) {
    const q = input.q;
    and.push({
      OR: [
        { requisitionNo: { contains: q, mode: "insensitive" } },
        { purpose: { contains: q, mode: "insensitive" } },
        { chemical: { name: { contains: q, mode: "insensitive" } } },
        { chemical: { code: { contains: q, mode: "insensitive" } } },
        { batch: { batchNo: { contains: q, mode: "insensitive" } } },
        { applicant: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }

  const where: Prisma.RequisitionWhereInput =
    and.length > 0 ? { AND: and } : {};

  const [total, requisitions] = await Promise.all([
    prisma.requisition.count({ where }),
    prisma.requisition.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      select: {
        id: true,
        requisitionNo: true,
        status: true,
        currentStep: true,
        quantity: true,
        unit: true,
        purpose: true,
        createdAt: true,
        applicant: { select: { name: true } },
        chemical: {
          select: { name: true, code: true, hazardLevel: true },
        },
        batch: { select: { batchNo: true } },
      },
    }),
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(total / input.pageSize),
  );
  const page = Math.min(Math.max(input.page, 1), totalPages);

  return {
    total,
    page,
    pageSize: input.pageSize,
    totalPages,
    items: requisitions.map((requisition) => {
      const chain = chains.get(requisition.chemical.hazardLevel) ?? [];
      const totalSteps = chain.length;
      const isPending =
        requisition.status === RequisitionStatus.PENDING_TEACHER ||
        requisition.status === RequisitionStatus.PENDING_SAFETY ||
        requisition.status === RequisitionStatus.PENDING_ADMIN;
      return {
        id: requisition.id,
        requisitionNo: requisition.requisitionNo,
        status: requisition.status,
        currentStep: requisition.currentStep,
        totalSteps,
        progress: progressFor(requisition.currentStep, totalSteps),
        currentApproverRole: isPending
          ? (chain[requisition.currentStep - 1] ?? null)
          : null,
        quantity: requisition.quantity.toFixed(3),
        unit: requisition.unit,
        purpose: requisition.purpose,
        createdAt: requisition.createdAt,
        applicantName: requisition.applicant.name,
        chemicalName: requisition.chemical.name,
        chemicalCode: requisition.chemical.code,
        chemicalHazardLevel: requisition.chemical.hazardLevel,
        batchNo: requisition.batch.batchNo,
      };
    }),
  };
}

export async function listApprovalTodos(
  actor: RequisitionViewer,
): Promise<ApprovalTodoItem[]> {
  const [rules, pending] = await Promise.all([
    prisma.approvalRule.findMany({
      select: { hazardLevel: true, approverRoles: true, enabled: true },
    }),
    prisma.requisition.findMany({
      where: {
        status: {
          in: [
            RequisitionStatus.PENDING_TEACHER,
            RequisitionStatus.PENDING_SAFETY,
            RequisitionStatus.PENDING_ADMIN,
          ],
        },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        requisitionNo: true,
        applicantId: true,
        status: true,
        currentStep: true,
        quantity: true,
        unit: true,
        purpose: true,
        createdAt: true,
        applicant: { select: { name: true } },
        chemical: {
          select: { name: true, code: true, hazardLevel: true },
        },
        batch: { select: { batchNo: true } },
      },
    }),
  ]);

  const ruleMap = new Map(
    rules.map((rule) => [rule.hazardLevel, rule]),
  );
  const todos: ApprovalTodoItem[] = [];

  for (const requisition of pending) {
    const rule = ruleMap.get(requisition.chemical.hazardLevel);
    if (!rule || !rule.enabled) {
      continue;
    }
    const chain = parseApproverRoles(rule.approverRoles);
    const expectedRole = chain[requisition.currentStep - 1];
    if (!expectedRole) {
      continue;
    }
    if (statusForApprovalRole(expectedRole) !== requisition.status) {
      continue;
    }
    if (expectedRole !== actor.role) {
      continue;
    }
    if (requisition.applicantId === actor.id) {
      continue;
    }
    if (
      !(await canApproveStep(
        rule,
        requisition.currentStep,
        actor,
      ))
    ) {
      continue;
    }

    todos.push({
      id: requisition.id,
      requisitionNo: requisition.requisitionNo,
      status: requisition.status,
      currentStep: requisition.currentStep,
      totalSteps: chain.length,
      progress: progressFor(requisition.currentStep, chain.length),
      currentApproverRole: expectedRole,
      quantity: requisition.quantity.toFixed(3),
      unit: requisition.unit,
      purpose: requisition.purpose,
      createdAt: requisition.createdAt,
      applicantName: requisition.applicant.name,
      chemicalName: requisition.chemical.name,
      chemicalCode: requisition.chemical.code,
      chemicalHazardLevel: requisition.chemical.hazardLevel,
      batchNo: requisition.batch.batchNo,
    });
  }

  return todos;
}

export async function getRequisitionDetailForViewer(
  id: string,
  actor: RequisitionViewer,
): Promise<RequisitionDetailResult | null> {
  const requisition = await prisma.requisition.findUnique({
    where: { id },
    select: {
      id: true,
      requisitionNo: true,
      status: true,
      currentStep: true,
      applicantId: true,
      quantity: true,
      unit: true,
      purpose: true,
      projectName: true,
      expectedReturnDate: true,
      createdAt: true,
      updatedAt: true,
      issuedAt: true,
      usedAt: true,
      rejectReason: true,
      applicant: { select: { name: true, username: true } },
      chemical: {
        select: {
          id: true,
          code: true,
          name: true,
          hazardLevel: true,
          nearExpiryDays: true,
          criticalExpiryDays: true,
        },
      },
      batch: {
        select: {
          id: true,
          batchNo: true,
          expiryDate: true,
          status: true,
          storageLocation: true,
          availableQuantity: true,
        },
      },
      approvalRecords: {
        orderBy: { step: "asc" },
        select: {
          id: true,
          step: true,
          approverRole: true,
          action: true,
          comment: true,
          createdAt: true,
          approver: { select: { name: true } },
        },
      },
      usageRecord: {
        select: {
          id: true,
          usedQuantity: true,
          returnedQuantity: true,
          usageDate: true,
          remark: true,
        },
      },
      wasteRecords: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          wasteNo: true,
          chemicalName: true,
          category: true,
          quantity: true,
          unit: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });
  if (!requisition) {
    return null;
  }

  const rules = await prisma.approvalRule.findMany({
    select: { hazardLevel: true, approverRoles: true, enabled: true },
  });
  const chain = (() => {
    const rule = rules.find(
      (item) => item.hazardLevel === requisition.chemical.hazardLevel,
    );
    return rule?.enabled ? parseApproverRoles(rule.approverRoles) : [];
  })();

  let canView = false;
  if (actor.role === Role.STUDENT) {
    canView = requisition.applicantId === actor.id;
  } else if (actor.role === Role.TEACHER) {
    canView =
      requisition.applicantId === actor.id ||
      chain.includes(Role.TEACHER);
  } else {
    canView = true;
  }
  if (!canView) {
    return { canView: false };
  }

  const wasteIds = requisition.wasteRecords.map((waste) => waste.id);
  const [inventoryTransactions, auditLogs] = await Promise.all([
    prisma.inventoryTransaction.findMany({
      where: {
        OR: [
          { refType: "REQUISITION", refId: requisition.id },
          ...(requisition.usageRecord
            ? [
                {
                  refType: "USAGE",
                  refId: requisition.usageRecord.id,
                },
              ]
            : []),
        ],
      },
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
      },
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          {
            targetType: "Requisition",
            targetId: requisition.id,
          },
          ...(wasteIds.length > 0
            ? [
                {
                  targetType: "WasteRecord",
                  targetId: { in: wasteIds },
                },
              ]
            : []),
          {
            targetType: "Batch",
            targetId: requisition.batch.id,
            action: AUDIT_ACTIONS.BATCH_SCRAP,
          },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        module: true,
        action: true,
        userName: true,
        targetType: true,
        targetId: true,
        detail: true,
        createdAt: true,
      },
    }),
  ]);

  const totalSteps = chain.length;
  const isPending =
    requisition.status === RequisitionStatus.PENDING_TEACHER ||
    requisition.status === RequisitionStatus.PENDING_SAFETY ||
    requisition.status === RequisitionStatus.PENDING_ADMIN;
  return {
    canView: true,
    id: requisition.id,
    requisitionNo: requisition.requisitionNo,
    status: requisition.status,
    currentStep: requisition.currentStep,
    totalSteps,
    progress: progressFor(requisition.currentStep, totalSteps),
    currentApproverRole: isPending
      ? (chain[requisition.currentStep - 1] ?? null)
      : null,
    quantity: requisition.quantity.toFixed(3),
    unit: requisition.unit,
    purpose: requisition.purpose,
    projectName: requisition.projectName,
    expectedReturnDate: requisition.expectedReturnDate,
    createdAt: requisition.createdAt,
    updatedAt: requisition.updatedAt,
    issuedAt: requisition.issuedAt,
    usedAt: requisition.usedAt,
    rejectReason: requisition.rejectReason,
    applicantId: requisition.applicantId,
    applicantName: requisition.applicant.name,
    applicantUsername: requisition.applicant.username,
    chemicalId: requisition.chemical.id,
    chemicalCode: requisition.chemical.code,
    chemicalName: requisition.chemical.name,
    chemicalHazardLevel: requisition.chemical.hazardLevel,
    batchId: requisition.batch.id,
    batchNo: requisition.batch.batchNo,
    batchExpiryDate: requisition.batch.expiryDate,
    batchStatus: requisition.batch.status,
    batchLocation: requisition.batch.storageLocation,
    batchAvailableQuantity: requisition.batch.availableQuantity.toFixed(3),
    batchWarningLevel: getWarningLevel(
      { expiryDate: requisition.batch.expiryDate },
      {
        nearExpiryDays: requisition.chemical.nearExpiryDays,
        criticalExpiryDays: requisition.chemical.criticalExpiryDays,
      },
      new Date(),
    ),
    approvals: requisition.approvalRecords.map((approval) => ({
      id: approval.id,
      step: approval.step,
      approverRole: approval.approverRole,
      approverName: approval.approver.name,
      action: approval.action,
      comment: approval.comment,
      createdAt: approval.createdAt,
    })),
    usage: requisition.usageRecord
      ? {
          usedQuantity: requisition.usageRecord.usedQuantity.toFixed(3),
          returnedQuantity:
            requisition.usageRecord.returnedQuantity.toFixed(3),
          usageDate: requisition.usageRecord.usageDate,
          remark: requisition.usageRecord.remark,
        }
      : null,
    wasteRecords: requisition.wasteRecords.map((waste) => ({
      id: waste.id,
      wasteNo: waste.wasteNo,
      chemicalName: waste.chemicalName,
      category: waste.category,
      quantity: waste.quantity.toFixed(3),
      unit: waste.unit,
      status: waste.status,
      createdAt: waste.createdAt,
    })),
    inventoryTransactions: inventoryTransactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      quantity: transaction.quantity.toFixed(3),
      balanceAfter: transaction.balanceAfter.toFixed(3),
      refType: transaction.refType,
      refId: transaction.refId,
      remark: transaction.remark,
      createdAt: transaction.createdAt,
    })),
    auditLogs,
    canWithdraw:
      requisition.applicantId === actor.id &&
      canTransition(
        "requisition",
        requisition.status,
        RequisitionStatus.CANCELLED,
      ),
    canIssue:
      canTransition(
        "requisition",
        requisition.status,
        RequisitionStatus.ISSUED,
      ) &&
      (await canConfirmIssue(actor, requisition.applicantId)),
    canRegisterUsage:
      canTransition(
        "requisition",
        requisition.status,
        RequisitionStatus.USED,
      ) &&
      (await canRegisterUsage(actor, requisition.applicantId)),
  };
}
