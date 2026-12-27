import {
  ApprovalAction,
  BatchStatus,
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";

export const REQUISITION_TRANSITIONS: Record<
  RequisitionStatus,
  readonly RequisitionStatus[]
> = {
  [RequisitionStatus.PENDING_TEACHER]: [
    RequisitionStatus.PENDING_SAFETY,
    RequisitionStatus.PENDING_ADMIN,
    RequisitionStatus.APPROVED,
    RequisitionStatus.REJECTED,
    RequisitionStatus.CANCELLED,
  ],
  [RequisitionStatus.PENDING_SAFETY]: [
    RequisitionStatus.PENDING_TEACHER,
    RequisitionStatus.PENDING_ADMIN,
    RequisitionStatus.APPROVED,
    RequisitionStatus.REJECTED,
    RequisitionStatus.CANCELLED,
  ],
  [RequisitionStatus.PENDING_ADMIN]: [
    RequisitionStatus.PENDING_TEACHER,
    RequisitionStatus.PENDING_SAFETY,
    RequisitionStatus.APPROVED,
    RequisitionStatus.REJECTED,
    RequisitionStatus.CANCELLED,
  ],
  [RequisitionStatus.APPROVED]: [
    RequisitionStatus.ISSUED,
    RequisitionStatus.CANCELLED,
  ],
  [RequisitionStatus.ISSUED]: [RequisitionStatus.USED],
  [RequisitionStatus.USED]: [],
  [RequisitionStatus.REJECTED]: [],
  [RequisitionStatus.CANCELLED]: [],
};

export const BATCH_TRANSITIONS: Record<
  BatchStatus,
  readonly BatchStatus[]
> = {
  IN_STOCK: ["EXHAUSTED", "EXPIRED_LOCKED", "DISPOSED"],
  EXHAUSTED: ["IN_STOCK", "DISPOSED"],
  EXPIRED_LOCKED: ["DISPOSED"],
  DISPOSED: [],
};

export function canTransitionRequisition(
  from: RequisitionStatus,
  to: RequisitionStatus,
): boolean {
  return REQUISITION_TRANSITIONS[from].includes(to);
}

export function assertRequisitionTransition(
  from: RequisitionStatus,
  to: RequisitionStatus,
): void {
  if (!canTransitionRequisition(from, to)) {
    throw new Error(`不允许的领用状态流转：${from} → ${to}`);
  }
}

export function getBatchStatusAfterReturn(
  currentStatus: BatchStatus,
  expired: boolean,
): BatchStatus {
  if (expired) {
    return BatchStatus.EXPIRED_LOCKED;
  }
  if (currentStatus === BatchStatus.EXHAUSTED) {
    return BatchStatus.IN_STOCK;
  }
  return currentStatus;
}

export function statusForApprovalRole(role: Role): RequisitionStatus {
  if (role === Role.SAFETY_OFFICER) {
    return RequisitionStatus.PENDING_SAFETY;
  }
  if (role === Role.ADMIN) {
    return RequisitionStatus.PENDING_ADMIN;
  }
  return RequisitionStatus.PENDING_TEACHER;
}

export function getStatusForCurrentStep(
  chain: Role[],
  currentStep: number,
): RequisitionStatus {
  const role = chain[currentStep - 1];
  if (!role) {
    return RequisitionStatus.APPROVED;
  }
  return statusForApprovalRole(role);
}

export function getNextRequisitionStatus(
  chain: Role[],
  currentStep: number,
  action: ApprovalAction,
): RequisitionStatus {
  if (action === ApprovalAction.REJECT) {
    return RequisitionStatus.REJECTED;
  }

  const nextRole = chain[currentStep];
  return nextRole
    ? statusForApprovalRole(nextRole)
    : RequisitionStatus.APPROVED;
}
