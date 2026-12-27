import { describe, expect, it } from "vitest";

import {
  ApprovalAction,
  BatchStatus,
  RequisitionStatus,
  Role,
} from "@/generated/prisma/client";
import {
  canTransitionRequisition,
  getBatchStatusAfterReturn,
  getNextRequisitionStatus,
  getStatusForCurrentStep,
} from "@/lib/domain/lifecycle";

describe("领用申请状态机", () => {
  it("普通级教师单级审批：待教师 → 已通过 → 已领用 → 已完成", () => {
    const chain = [Role.TEACHER];
    const initial = getStatusForCurrentStep(chain, 1);
    expect(initial).toBe(RequisitionStatus.PENDING_TEACHER);

    const afterTeacher = getNextRequisitionStatus(
      chain,
      1,
      ApprovalAction.APPROVE,
    );
    expect(afterTeacher).toBe(RequisitionStatus.APPROVED);
    expect(canTransitionRequisition(initial, afterTeacher)).toBe(true);
    expect(
      canTransitionRequisition(afterTeacher, RequisitionStatus.ISSUED),
    ).toBe(true);
    expect(
      canTransitionRequisition(
        RequisitionStatus.ISSUED,
        RequisitionStatus.USED,
      ),
    ).toBe(true);
  });

  it("管制级两级审批：先教师后安全员", () => {
    const chain = [Role.TEACHER, Role.SAFETY_OFFICER];
    expect(getStatusForCurrentStep(chain, 1)).toBe(
      RequisitionStatus.PENDING_TEACHER,
    );
    expect(
      getNextRequisitionStatus(chain, 1, ApprovalAction.APPROVE),
    ).toBe(RequisitionStatus.PENDING_SAFETY);
    expect(getStatusForCurrentStep(chain, 2)).toBe(
      RequisitionStatus.PENDING_SAFETY,
    );
    expect(
      getNextRequisitionStatus(chain, 2, ApprovalAction.APPROVE),
    ).toBe(RequisitionStatus.APPROVED);
  });

  it("动态审批链从安全员开始时，初始状态为待安全员复核", () => {
    const chain = [Role.SAFETY_OFFICER];
    expect(getStatusForCurrentStep(chain, 1)).toBe(
      RequisitionStatus.PENDING_SAFETY,
    );
    expect(
      getNextRequisitionStatus(chain, 1, ApprovalAction.APPROVE),
    ).toBe(RequisitionStatus.APPROVED);
  });

  it("审批链显式包含管理员时，进入待管理员审批", () => {
    const chain = [Role.TEACHER, Role.ADMIN];
    expect(getStatusForCurrentStep(chain, 2)).toBe(
      RequisitionStatus.PENDING_ADMIN,
    );
    expect(
      getNextRequisitionStatus(chain, 1, ApprovalAction.APPROVE),
    ).toBe(RequisitionStatus.PENDING_ADMIN);
    expect(
      getNextRequisitionStatus(chain, 2, ApprovalAction.APPROVE),
    ).toBe(RequisitionStatus.APPROVED);
  });

  it("余量回库按有效期恢复或锁定批次", () => {
    expect(
      getBatchStatusAfterReturn(BatchStatus.EXHAUSTED, false),
    ).toBe(BatchStatus.IN_STOCK);
    expect(
      getBatchStatusAfterReturn(BatchStatus.EXHAUSTED, true),
    ).toBe(BatchStatus.EXPIRED_LOCKED);
    expect(
      getBatchStatusAfterReturn(BatchStatus.IN_STOCK, false),
    ).toBe(BatchStatus.IN_STOCK);
    expect(
      getBatchStatusAfterReturn(BatchStatus.EXPIRED_LOCKED, false),
    ).toBe(BatchStatus.EXPIRED_LOCKED);
  });

  it("驳回只能从审批中状态进入，已通过后不能回退", () => {
    expect(
      getNextRequisitionStatus(
        [Role.TEACHER],
        1,
        ApprovalAction.REJECT,
      ),
    ).toBe(RequisitionStatus.REJECTED);
    expect(
      canTransitionRequisition(
        RequisitionStatus.PENDING_TEACHER,
        RequisitionStatus.REJECTED,
      ),
    ).toBe(true);
    expect(
      canTransitionRequisition(
        RequisitionStatus.APPROVED,
        RequisitionStatus.PENDING_TEACHER,
      ),
    ).toBe(false);
  });
});
