import {
  AlertStatus,
  BatchStatus,
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";

export type StateMachineEntity = "requisition" | "batch" | "waste" | "alert";

type EntityStateMap = {
  requisition: RequisitionStatus;
  batch: BatchStatus;
  waste: WasteStatus;
  alert: AlertStatus;
};

export const STATE_TRANSITIONS = {
  requisition: {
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
    [RequisitionStatus.APPROVED]: [RequisitionStatus.ISSUED],
    [RequisitionStatus.ISSUED]: [RequisitionStatus.USED],
    [RequisitionStatus.USED]: [],
    [RequisitionStatus.REJECTED]: [],
    [RequisitionStatus.CANCELLED]: [],
  },
  batch: {
    [BatchStatus.IN_STOCK]: [
      BatchStatus.EXHAUSTED,
      BatchStatus.EXPIRED_LOCKED,
      BatchStatus.DISPOSED,
    ],
    [BatchStatus.EXHAUSTED]: [
      BatchStatus.IN_STOCK,
      BatchStatus.EXPIRED_LOCKED,
      BatchStatus.DISPOSED,
    ],
    [BatchStatus.EXPIRED_LOCKED]: [
      BatchStatus.IN_STOCK,
      BatchStatus.DISPOSED,
    ],
    [BatchStatus.DISPOSED]: [],
  },
  waste: {
    [WasteStatus.GENERATED]: [WasteStatus.TEMP_STORED],
    [WasteStatus.TEMP_STORED]: [WasteStatus.HANDED_OVER],
    [WasteStatus.HANDED_OVER]: [WasteStatus.DISPOSED],
    [WasteStatus.DISPOSED]: [],
  },
  alert: {
    [AlertStatus.OPEN]: [
      AlertStatus.ACKNOWLEDGED,
      AlertStatus.RESOLVED,
    ],
    [AlertStatus.ACKNOWLEDGED]: [AlertStatus.RESOLVED],
    [AlertStatus.RESOLVED]: [],
  },
} satisfies {
  [Entity in StateMachineEntity]: Record<
    EntityStateMap[Entity],
    readonly EntityStateMap[Entity][]
  >;
};

export function canTransition<Entity extends StateMachineEntity>(
  entity: Entity,
  from: EntityStateMap[Entity],
  to: EntityStateMap[Entity],
): boolean {
  const table = STATE_TRANSITIONS[entity] as Record<
    string,
    readonly string[]
  >;
  return (table[from as string] ?? []).includes(to as string);
}

export function assertTransition<Entity extends StateMachineEntity>(
  entity: Entity,
  from: EntityStateMap[Entity],
  to: EntityStateMap[Entity],
): void {
  if (!canTransition(entity, from, to)) {
    throw new Error(`不允许的状态流转（${entity}）：${from} → ${to}`);
  }
}
