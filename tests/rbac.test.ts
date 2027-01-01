import { describe, expect, it, vi } from "vitest";

import { RequisitionStatus, Role } from "@/generated/prisma/client";

// 纯权限矩阵测试不进入认证流程，避免加载 NextAuth 的服务端模块。
vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));
import {
  canRoleApprove,
  canViewAllWaste,
  canViewWasteRecord,
  DEFAULT_ROLE_PERMISSIONS,
  getApprovalStepRole,
  getInitialRequisitionStatus,
  parseApproverRoles,
  PERMISSIONS,
  type ApprovalRuleLike,
  type RbacActor,
} from "@/lib/rbac";

function hasPermission(role: Role, code: string) {
  return DEFAULT_ROLE_PERMISSIONS[role]?.includes(
    code as (typeof DEFAULT_ROLE_PERMISSIONS)[Role][number],
  );
}

describe("默认角色权限矩阵", () => {
  it("学生可发起申请与登记，但不能审批、处置预警或进入后台", () => {
    expect(hasPermission(Role.STUDENT, PERMISSIONS.REQUISITION_CREATE)).toBe(
      true,
    );
    expect(hasPermission(Role.STUDENT, PERMISSIONS.REQUISITION_CANCEL)).toBe(
      true,
    );
    expect(hasPermission(Role.STUDENT, PERMISSIONS.USAGE_CREATE)).toBe(true);
    expect(hasPermission(Role.STUDENT, PERMISSIONS.WASTE_CREATE)).toBe(true);
    expect(hasPermission(Role.STUDENT, PERMISSIONS.APPROVAL_TEACHER)).toBe(
      false,
    );
    expect(hasPermission(Role.STUDENT, PERMISSIONS.APPROVAL_SAFETY)).toBe(
      false,
    );
    expect(hasPermission(Role.STUDENT, PERMISSIONS.WARNING_MANAGE)).toBe(
      false,
    );
    expect(hasPermission(Role.STUDENT, PERMISSIONS.ADMIN_USER)).toBe(false);
    expect(hasPermission(Role.STUDENT, PERMISSIONS.AUDIT_READ)).toBe(false);
  });

  it("教师可审批教师步骤与查看报表，但不能安全复核或后台管理", () => {
    expect(hasPermission(Role.TEACHER, PERMISSIONS.APPROVAL_TEACHER)).toBe(
      true,
    );
    expect(hasPermission(Role.TEACHER, PERMISSIONS.REPORT_READ)).toBe(true);
    expect(hasPermission(Role.TEACHER, PERMISSIONS.APPROVAL_SAFETY)).toBe(false);
    expect(hasPermission(Role.TEACHER, PERMISSIONS.WARNING_MANAGE)).toBe(false);
    expect(hasPermission(Role.TEACHER, PERMISSIONS.ADMIN_RULE)).toBe(false);
  });

  it("安全员可复核、处置预警与废液、查看审计，但不能后台管理", () => {
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.APPROVAL_SAFETY)).toBe(
      true,
    );
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.WARNING_MANAGE)).toBe(
      true,
    );
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.WASTE_MANAGE)).toBe(
      true,
    );
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.AUDIT_READ)).toBe(
      true,
    );
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.APPROVAL_TEACHER)).toBe(
      false,
    );
    expect(hasPermission(Role.SAFETY_OFFICER, PERMISSIONS.ADMIN_USER)).toBe(
      false,
    );
  });

  it("管理员拥有完整权限并包含教师/安全员关键能力", () => {
    for (const code of Object.values(PERMISSIONS)) {
      expect(hasPermission(Role.ADMIN, code)).toBe(true);
    }
  });
});

describe("审批步骤与审批资格判定", () => {
  const highRiskRule: ApprovalRuleLike = {
    approverRoles: ["TEACHER", "SAFETY_OFFICER"],
    enabled: true,
  };

  it("按审批链步骤解析所需角色", () => {
    expect(getApprovalStepRole(highRiskRule, 1)).toBe(Role.TEACHER);
    expect(getApprovalStepRole(highRiskRule, 2)).toBe(Role.SAFETY_OFFICER);
    expect(getApprovalStepRole(highRiskRule, 3)).toBeNull();
    expect(getApprovalStepRole(highRiskRule, 0)).toBeNull();
    expect(
      getApprovalStepRole({ ...highRiskRule, enabled: false }, 1),
    ).toBeNull();
  });

  it("教师与安全员分别需要自己的审批权限码", () => {
    expect(
      canRoleApprove(Role.TEACHER, [PERMISSIONS.APPROVAL_TEACHER]),
    ).toBe(true);
    expect(
      canRoleApprove(Role.TEACHER, [PERMISSIONS.APPROVAL_READ]),
    ).toBe(false);
    expect(
      canRoleApprove(Role.SAFETY_OFFICER, [PERMISSIONS.APPROVAL_SAFETY]),
    ).toBe(true);
    expect(
      canRoleApprove(Role.SAFETY_OFFICER, [PERMISSIONS.APPROVAL_READ]),
    ).toBe(false);
    expect(
      canRoleApprove(Role.ADMIN, [PERMISSIONS.APPROVAL_READ]),
    ).toBe(true);
    expect(canRoleApprove(Role.STUDENT, Object.values(PERMISSIONS))).toBe(
      false,
    );
  });

  it("审批链只保留教师、安全员、管理员并决定初始状态", () => {
    expect(
      parseApproverRoles(["TEACHER", "BOSS", "SAFETY_OFFICER", null]),
    ).toEqual([Role.TEACHER, Role.SAFETY_OFFICER]);
    expect(getInitialRequisitionStatus([Role.TEACHER])).toBe(
      RequisitionStatus.PENDING_TEACHER,
    );
    expect(getInitialRequisitionStatus([Role.SAFETY_OFFICER])).toBe(
      RequisitionStatus.PENDING_SAFETY,
    );
    expect(getInitialRequisitionStatus([Role.ADMIN])).toBe(
      RequisitionStatus.PENDING_ADMIN,
    );
    expect(getInitialRequisitionStatus([])).toBe(
      RequisitionStatus.PENDING_TEACHER,
    );
  });
});

describe("废液可见范围", () => {
  const student: RbacActor = { id: "student", role: Role.STUDENT };
  const teacher: RbacActor = { id: "teacher", role: Role.TEACHER };
  const safety: RbacActor = { id: "safety", role: Role.SAFETY_OFFICER };
  const admin: RbacActor = { id: "admin", role: Role.ADMIN };

  it("教师/安全员/管理员可查看全部废液，学生仅看本人相关", () => {
    expect(canViewAllWaste(teacher)).toBe(true);
    expect(canViewAllWaste(safety)).toBe(true);
    expect(canViewAllWaste(admin)).toBe(true);
    expect(canViewAllWaste(student)).toBe(false);
  });

  it("学生只能查看自己创建或本人申请关联的废液", () => {
    expect(
      canViewWasteRecord(student, {
        createdById: "student",
        requisitionApplicantId: null,
      }),
    ).toBe(true);
    expect(
      canViewWasteRecord(student, {
        createdById: "other",
        requisitionApplicantId: "student",
      }),
    ).toBe(true);
    expect(
      canViewWasteRecord(student, {
        createdById: "other",
        requisitionApplicantId: "other",
      }),
    ).toBe(false);
    expect(
      canViewWasteRecord(teacher, {
        createdById: "other",
        requisitionApplicantId: "other",
      }),
    ).toBe(true);
  });
});
