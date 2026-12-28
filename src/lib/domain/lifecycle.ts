import {
  ApprovalAction,
  BatchStatus,
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";
import {
  assertTransition,
  canTransition,
  STATE_TRANSITIONS,
} from "@/lib/domain/state-machine";

export const REQUISITION_TRANSITIONS = STATE_TRANSITIONS.requisition;
export const BATCH_TRANSITIONS = STATE_TRANSITIONS.batch;

export function canTransitionRequisition(
  from: RequisitionStatus,
  to: RequisitionStatus,
): boolean {
  return canTransition("requisition", from, to);
}

export function assertRequisitionTransition(
  from: RequisitionStatus,
  to: RequisitionStatus,
): void {
  assertTransition("requisition", from, to);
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
