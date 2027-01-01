import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// 集成测试直接调用 service，不经过登录会话；避免加载 NextAuth 的服务端模块。
vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

import {
  AlertStatus,
  ApprovalAction,
  BatchStatus,
  RequisitionStatus,
  Role,
  WarningLevel,
} from "@/generated/prisma/client";
import { isSessionCurrent } from "@/lib/domain/session";
import { prisma } from "@/lib/prisma";
import {
  hasPermission,
  PERMISSIONS,
} from "@/lib/rbac";
import { inboundBatch } from "@/lib/services/batch.service";
import { getRequisitionDetailForViewer } from "@/lib/services/requisition-query.service";
import {
  cancelRequisition,
  createRequisition,
  issueRequisition,
  processApproval,
  type ServiceActor,
} from "@/lib/services/requisition";
import {
  createUser,
  resetUserPassword,
} from "@/lib/services/user.service";
import {
  advanceWaste,
  createScrapWasteForBatch,
  createWaste,
} from "@/lib/services/waste.service";
import { handleAlert } from "@/lib/services/warning.service";

const IP = "security-test";

let admin: ServiceActor;
let teacher: ServiceActor;
let safety: ServiceActor;
let studentSec: ServiceActor;
let highRiskChemicalId: string;
let highRiskBatchId: string;
let seedRequisitionId: string;
let securityRequisitionId: string;
let expiredBatchId: string;
let l3AlertId: string;

describe("安全加固与越权场景", () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);

    const users = await prisma.user.findMany({
      where: {
        username: { in: ["admin01", "teacher01", "safety01", "student01"] },
      },
      select: { id: true, username: true, name: true, role: true },
    });
    const byUsername = new Map(users.map((user) => [user.username, user]));
    const pick = (username: string): ServiceActor => {
      const user = byUsername.get(username);
      if (!user) {
        throw new Error(`测试库缺少种子用户：${username}`);
      }
      return user;
    };
    admin = pick("admin01");
    teacher = pick("teacher01");
    safety = pick("safety01");

    const chemical = await prisma.chemical.findUniqueOrThrow({
      where: { code: "C-AS2O3" },
      select: { id: true, unit: true },
    });
    highRiskChemicalId = chemical.id;
    const batch = await prisma.batch.findFirstOrThrow({
      where: { chemicalId: chemical.id, batchNo: "B-AS2O3-01" },
      select: { id: true },
    });
    highRiskBatchId = batch.id;

    const seedRequisition = await prisma.requisition.findFirstOrThrow({
      where: { requisitionNo: "RQ-2026-001" },
      select: { id: true },
    });
    seedRequisitionId = seedRequisition.id;

    const createdUser = await createUser({
      actor: admin,
      username: "student_sec",
      password: "123456",
      name: "越权测试学生",
      studentNo: "SEC2026001",
      role: Role.STUDENT,
      department: "测试院系",
      lab: "测试实验室",
      ip: IP,
    });
    studentSec = {
      id: createdUser.id,
      name: "越权测试学生",
      role: Role.STUDENT,
    };

    const expiredBatch = await prisma.batch.create({
      data: {
        batchNo: "SEC-EXPIRED-01",
        chemicalId: chemical.id,
        expiryDate: new Date(Date.now() - 86_400_000),
        inboundDate: new Date(Date.now() - 7 * 86_400_000),
        initialQuantity: "1.000",
        availableQuantity: "1.000",
        unit: chemical.unit,
        status: BatchStatus.IN_STOCK,
        storageLocation: "安全测试库位",
      },
      select: { id: true },
    });
    expiredBatchId = expiredBatch.id;

    const alert = await prisma.alert.create({
      data: {
        batchId: expiredBatchId,
        level: WarningLevel.L3,
        status: AlertStatus.OPEN,
        message: "安全测试：过期批次",
        detectedAt: new Date(),
      },
      select: { id: true },
    });
    l3AlertId = alert.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("学生不能审批本人申请；教师通过后不能重复审批或跳过安全员直接领用", async () => {
    const created = await createRequisition({
      actor: studentSec,
      batchId: highRiskBatchId,
      quantity: "0.010",
      purpose: "安全测试：越权审批",
      ip: IP,
    });
    securityRequisitionId = created.id;

    await expect(
      processApproval({
        actor: studentSec,
        requisitionId: securityRequisitionId,
        action: ApprovalAction.APPROVE,
        comment: "学生自称审批",
        ip: IP,
      }),
    ).rejects.toThrow("审批人不能审批自己提交的申请");

    await processApproval({
      actor: teacher,
      requisitionId: securityRequisitionId,
      action: ApprovalAction.APPROVE,
      comment: "教师通过",
      ip: IP,
    });
    await expect(
      processApproval({
        actor: teacher,
        requisitionId: securityRequisitionId,
        action: ApprovalAction.APPROVE,
        comment: "重复审批",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权审批该步骤");
    await expect(
      issueRequisition({
        actor: teacher,
        requisitionId: securityRequisitionId,
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权确认该申请的领用");

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: securityRequisitionId },
      select: { status: true, currentStep: true },
    });
    expect(row).toEqual({
      status: RequisitionStatus.PENDING_SAFETY,
      currentStep: 2,
    });
  });

  it("非本人不能查看或撤回他人申请", async () => {
    const detail = await getRequisitionDetailForViewer(seedRequisitionId, {
      id: studentSec.id,
      role: Role.STUDENT,
    });
    expect(detail).toEqual({ canView: false });

    await expect(
      cancelRequisition({
        actor: studentSec,
        requisitionId: seedRequisitionId,
        ip: IP,
      }),
    ).rejects.toThrow("只能撤回自己的领用申请");
  });

  it("学生没有后台与用户管理权限", async () => {
    expect(await hasPermission(studentSec, PERMISSIONS.ADMIN_USER)).toBe(false);
    expect(await hasPermission(studentSec, PERMISSIONS.ADMIN_ROLE)).toBe(false);
    await expect(
      createUser({
        actor: studentSec,
        username: "should_not_exist",
        password: "123456",
        name: "越权创建",
        studentNo: "SEC-BAD",
        role: Role.STUDENT,
        department: "测试",
        lab: "测试",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号没有用户管理权限");
  });

  it("普通用户不能调用批次入库", async () => {
    await expect(
      inboundBatch({
        actor: studentSec,
        chemicalId: highRiskChemicalId,
        batchNo: "SEC-UNAUTHORIZED-INBOUND",
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
        initialQuantity: "1.000",
        keeperId: studentSec.id,
        ip: IP,
      }),
    ).rejects.toThrow("当前账号没有批次入库权限");
  });

  it("非安全员不能处理预警，L3 预警不能直接解决", async () => {
    await expect(
      handleAlert({
        actor: studentSec,
        alertId: l3AlertId,
        action: "RESOLVE",
        note: "学生越权解决",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权处理预警");
    await expect(
      handleAlert({
        actor: teacher,
        alertId: l3AlertId,
        action: "RESOLVE",
        note: "教师越权解决",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权处理预警");
    await expect(
      handleAlert({
        actor: safety,
        alertId: l3AlertId,
        action: "RESOLVE",
        note: "安全员直接解决 L3",
        ip: IP,
      }),
    ).rejects.toThrow("L3 过期批次需通过过期批次处置流程关闭");

    const alert = await prisma.alert.findUniqueOrThrow({
      where: { id: l3AlertId },
      select: { status: true },
    });
    expect(alert.status).toBe(AlertStatus.OPEN);
  });

  it("非安全员不能推进废液处置", async () => {
    const waste = await createWaste({
      actor: studentSec,
      batchId: highRiskBatchId,
      category: "废液",
      quantity: "0.001",
      generationDate: new Date(),
      ip: IP,
    });
    await expect(
      advanceWaste({
        actor: teacher,
        wasteId: waste.id,
        storageLocation: "越权暂存",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权推进废液处置状态");
    await expect(
      advanceWaste({
        actor: studentSec,
        wasteId: waste.id,
        storageLocation: "越权暂存",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权推进废液处置状态");
    await expect(
      createScrapWasteForBatch({
        actor: teacher,
        batchId: expiredBatchId,
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权创建过期批次报废记录");
    await expect(
      createScrapWasteForBatch({
        actor: studentSec,
        batchId: expiredBatchId,
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权创建过期批次报废记录");
  });

  it("超单次额度、负数量与过期在库批次均被拒绝", async () => {
    await expect(
      createRequisition({
        actor: studentSec,
        batchId: highRiskBatchId,
        quantity: "0.200",
        purpose: "安全测试：超额",
        ip: IP,
      }),
    ).rejects.toThrow("超过该等级的单次领用额度");
    await expect(
      createRequisition({
        actor: studentSec,
        batchId: highRiskBatchId,
        quantity: "-0.010",
        purpose: "安全测试：负数",
        ip: IP,
      }),
    ).rejects.toThrow("领用数量必须是最多三位小数的非负数");
    await expect(
      createRequisition({
        actor: studentSec,
        batchId: expiredBatchId,
        quantity: "0.010",
        purpose: "安全测试：过期批次",
        ip: IP,
      }),
    ).rejects.toThrow("该批次已过期，禁止新建领用");
    await expect(
      inboundBatch({
        actor: safety,
        chemicalId: highRiskChemicalId,
        batchNo: "SEC-NEGATIVE",
        expiryDate: new Date(Date.now() + 30 * 86_400_000),
        initialQuantity: "-1.000",
        keeperId: safety.id,
        ip: IP,
      }),
    ).rejects.toThrow("入库数量必须是最多三位小数的正数");
  });

  it("重置密码会递增会话版本，旧会话立即失效", async () => {
    const before = await prisma.user.findUniqueOrThrow({
      where: { id: studentSec.id },
      select: { sessionVersion: true },
    });
    await resetUserPassword({
      actor: admin,
      userId: studentSec.id,
      newPassword: "654321",
      ip: IP,
    });
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: studentSec.id },
      select: { status: true, sessionVersion: true },
    });
    expect(after.sessionVersion).toBe(before.sessionVersion + 1);
    expect(
      isSessionCurrent(
        { status: after.status, sessionVersion: after.sessionVersion },
        before.sessionVersion,
      ),
    ).toBe(false);
  });

  it("审计日志不可修改或删除", async () => {
    const log = await prisma.auditLog.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    await expect(
      prisma.auditLog.update({
        where: { id: log.id },
        data: { action: "TAMPERED" },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.auditLog.delete({ where: { id: log.id } }),
    ).rejects.toThrow();
    const still = await prisma.auditLog.findUnique({
      where: { id: log.id },
      select: { action: true },
    });
    expect(still?.action).not.toBe("TAMPERED");
  });
});
