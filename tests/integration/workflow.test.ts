import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// 集成测试直接调用 service，不经过登录会话；避免加载 NextAuth 的服务端模块。
vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

import {
  AlertStatus,
  ApprovalAction,
  BatchStatus,
  HazardLevel,
  InventoryTxType,
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { BusinessError } from "@/lib/services/business-error";
import {
  createRequisition,
  issueRequisition,
  processApproval,
  registerUsage,
  type ServiceActor,
} from "@/lib/services/requisition";
import { getMonthlyUsedQuantity } from "@/lib/services/quota.service";
import {
  advanceWaste,
  createScrapWasteForBatch,
  createWaste,
} from "@/lib/services/waste.service";

const IP = "integration-test";

let student: ServiceActor;
let teacher: ServiceActor;
let safety: ServiceActor;
let highRiskBatchId: string;
let expiredBatchId: string;
let originalBatchQuantity: number;
let requisitionId: string;

describe("主流程集成测试（独立测试数据库）", () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
    expect(new URL(process.env.DATABASE_URL ?? "").pathname).toBe(
      "/lab_chem_test",
    );

    const users = await prisma.user.findMany({
      where: {
        username: { in: ["student01", "teacher01", "safety01"] },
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
    student = pick("student01");
    teacher = pick("teacher01");
    safety = pick("safety01");

    const chemical = await prisma.chemical.findUniqueOrThrow({
      where: { code: "C-AS2O3" },
      select: { id: true },
    });
    const batch = await prisma.batch.findFirstOrThrow({
      where: { chemicalId: chemical.id, batchNo: "B-AS2O3-01" },
      select: { id: true, availableQuantity: true },
    });
    highRiskBatchId = batch.id;
    originalBatchQuantity = Number(batch.availableQuantity);

    const expired = await prisma.batch.findFirstOrThrow({
      where: { batchNo: "B-KCN-02" },
      select: { id: true },
    });
    expiredBatchId = expired.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("提交高危申请后进入教师审批，批次库存不变", async () => {
    const created = await createRequisition({
      actor: student,
      batchId: highRiskBatchId,
      quantity: "0.050",
      purpose: "集成测试：高危化学品领用全流程",
      projectName: "自动化测试",
      expectedReturnDate: new Date(Date.now() + 7 * 86_400_000),
      ip: IP,
    });
    requisitionId = created.id;

    expect(created.status).toBe(RequisitionStatus.PENDING_TEACHER);
    expect(created.requisitionNo).toMatch(/^RQ-\d{8}-\d{4}$/);

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: { currentStep: true, status: true },
    });
    expect(row).toEqual({
      currentStep: 1,
      status: RequisitionStatus.PENDING_TEACHER,
    });
    const batch = await prisma.batch.findUniqueOrThrow({
      where: { id: highRiskBatchId },
      select: { availableQuantity: true },
    });
    expect(Number(batch.availableQuantity)).toBe(originalBatchQuantity);
  });

  it("学生不能审批本人申请", async () => {
    await expect(
      processApproval({
        actor: student,
        requisitionId,
        action: ApprovalAction.APPROVE,
        comment: "越权审批",
        ip: IP,
      }),
    ).rejects.toThrow("审批人不能审批自己提交的申请");
    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: { status: true },
    });
    expect(row.status).toBe(RequisitionStatus.PENDING_TEACHER);
  });

  it("教师审批通过后进入安全员复核，重复/越权审批被拒绝", async () => {
    await processApproval({
      actor: teacher,
      requisitionId,
      action: ApprovalAction.APPROVE,
      comment: "同意领用",
      ip: IP,
    });

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: {
        status: true,
        currentStep: true,
        approvalRecords: { select: { step: true, action: true } },
      },
    });
    expect(row.status).toBe(RequisitionStatus.PENDING_SAFETY);
    expect(row.currentStep).toBe(2);
    expect(row.approvalRecords).toEqual([
      { step: 1, action: ApprovalAction.APPROVE },
    ]);

    await expect(
      processApproval({
        actor: teacher,
        requisitionId,
        action: ApprovalAction.APPROVE,
        comment: "重复审批",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权审批该步骤");
    const after = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: { status: true, currentStep: true },
    });
    expect(after).toEqual({
      status: RequisitionStatus.PENDING_SAFETY,
      currentStep: 2,
    });
  });

  it("安全员复核通过后进入已通过待领用", async () => {
    await processApproval({
      actor: safety,
      requisitionId,
      action: ApprovalAction.APPROVE,
      comment: "安全复核通过",
      ip: IP,
    });
    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: {
        status: true,
        currentStep: true,
        approvalRecords: { select: { step: true } },
      },
    });
    expect(row.status).toBe(RequisitionStatus.APPROVED);
    expect(row.currentStep).toBe(3);
    expect(
      row.approvalRecords
        .map((record) => record.step)
        .sort((a, b) => a - b),
    ).toEqual([1, 2]);
  });

  it("教师不能确认领用；安全员确认后扣减库存并写流水", async () => {
    await expect(
      issueRequisition({ actor: teacher, requisitionId, ip: IP }),
    ).rejects.toThrow("当前账号无权确认该申请的领用");

    await issueRequisition({ actor: safety, requisitionId, ip: IP });

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: { status: true },
    });
    expect(row.status).toBe(RequisitionStatus.ISSUED);

    const batch = await prisma.batch.findUniqueOrThrow({
      where: { id: highRiskBatchId },
      select: { availableQuantity: true },
    });
    expect(Number(batch.availableQuantity)).toBeCloseTo(
      originalBatchQuantity - 0.05,
      3,
    );

    const transaction = await prisma.inventoryTransaction.findFirst({
      where: {
        batchId: highRiskBatchId,
        refType: "REQUISITION",
        refId: requisitionId,
        type: InventoryTxType.REQUISITION_OUT,
      },
      select: { quantity: true, balanceAfter: true },
    });
    expect(transaction).not.toBeNull();
    expect(Number(transaction?.quantity)).toBe(-0.05);
    expect(Number(transaction?.balanceAfter)).toBeCloseTo(
      originalBatchQuantity - 0.05,
      3,
    );
  });

  it("教师不能登记使用；学生登记后余量回库并写 RETURN 流水", async () => {
    await expect(
      registerUsage({
        actor: teacher,
        requisitionId,
        usedQuantity: "0.030",
        usageDate: new Date(),
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权登记该申请的使用记录");

    await registerUsage({
      actor: student,
      requisitionId,
      usedQuantity: "0.030",
      usageDate: new Date(),
      remark: "集成测试实际用量",
      ip: IP,
    });

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: requisitionId },
      select: {
        status: true,
        usageRecord: {
          select: { usedQuantity: true, returnedQuantity: true },
        },
      },
    });
    expect(row.status).toBe(RequisitionStatus.USED);
    expect(Number(row.usageRecord?.usedQuantity)).toBe(0.03);
    expect(Number(row.usageRecord?.returnedQuantity)).toBe(0.02);

    const batch = await prisma.batch.findUniqueOrThrow({
      where: { id: highRiskBatchId },
      select: { availableQuantity: true },
    });
    expect(Number(batch.availableQuantity)).toBeCloseTo(
      originalBatchQuantity - 0.03,
      3,
    );

    const transaction = await prisma.inventoryTransaction.findFirst({
      where: {
        batchId: highRiskBatchId,
        refType: "USAGE",
        type: InventoryTxType.RETURN,
      },
      select: { quantity: true, balanceAfter: true },
    });
    expect(Number(transaction?.quantity)).toBe(0.02);
    expect(Number(transaction?.balanceAfter)).toBeCloseTo(
      originalBatchQuantity - 0.03,
      3,
    );
  });

  it("废液登记→暂存→移交→处置闭环；学生不能推进处置", async () => {
    const waste = await createWaste({
      actor: student,
      batchId: highRiskBatchId,
      category: "废液",
      quantity: "0.020",
      generationDate: new Date(),
      ip: IP,
    });
    expect(waste.wasteNo).toMatch(/^WF-\d{8}-\d{4}$/);

    await expect(
      advanceWaste({
        actor: student,
        wasteId: waste.id,
        storageLocation: "越权暂存",
        ip: IP,
      }),
    ).rejects.toThrow("当前账号无权推进废液处置状态");

    await advanceWaste({
      actor: safety,
      wasteId: waste.id,
      storageLocation: "集成测试暂存柜",
      ip: IP,
    });
    await advanceWaste({
      actor: safety,
      wasteId: waste.id,
      handoverDate: new Date(),
      disposalCompany: "集成测试处置单位",
      receiver: "集成测试接收人",
      ip: IP,
    });
    await advanceWaste({
      actor: safety,
      wasteId: waste.id,
      disposalMethod: "集成测试焚烧处置",
      disposalDate: new Date(),
      ip: IP,
    });

    const disposed = await prisma.wasteRecord.findUniqueOrThrow({
      where: { id: waste.id },
      select: { status: true, disposedAt: true },
    });
    expect(disposed.status).toBe(WasteStatus.DISPOSED);
    expect(disposed.disposedAt).not.toBeNull();

    // 非过期批次处置废液不会自动报废批次
    const batch = await prisma.batch.findUniqueOrThrow({
      where: { id: highRiskBatchId },
      select: { status: true },
    });
    expect(batch.status).toBe(BatchStatus.IN_STOCK);
  });

  it("超出单次额度的申请被拒绝", async () => {
    const before = await prisma.requisition.count();
    await expect(
      createRequisition({
        actor: student,
        batchId: highRiskBatchId,
        quantity: "0.200",
        purpose: "集成测试超额申请",
        ip: IP,
      }),
    ).rejects.toThrow("超过该等级的单次领用额度");
    expect(await prisma.requisition.count()).toBe(before);
  });

  it("过期锁定批次不能新建领用申请", async () => {
    await expect(
      createRequisition({
        actor: student,
        batchId: expiredBatchId,
        quantity: "0.050",
        purpose: "集成测试过期批次",
        ip: IP,
      }),
    ).rejects.toThrow(/过期|锁定/);
  });

  it("教师驳回后申请回退为已驳回，且释放月度额度", async () => {
    const rejected = await createRequisition({
      actor: student,
      batchId: highRiskBatchId,
      quantity: "0.050",
      purpose: "集成测试驳回回退",
      ip: IP,
    });
    expect(rejected.status).toBe(RequisitionStatus.PENDING_TEACHER);

    await processApproval({
      actor: teacher,
      requisitionId: rejected.id,
      action: ApprovalAction.REJECT,
      comment: "集成测试：不同意本次领用",
      ip: IP,
    });

    const row = await prisma.requisition.findUniqueOrThrow({
      where: { id: rejected.id },
      select: { status: true, rejectReason: true },
    });
    expect(row.status).toBe(RequisitionStatus.REJECTED);
    expect(row.rejectReason).toBe("集成测试：不同意本次领用");

    const used = await getMonthlyUsedQuantity(prisma, {
      applicantId: student.id,
      hazardLevel: HazardLevel.HIGH_RISK,
      now: new Date(),
    });
    expect(used).toBeCloseTo(0.05, 3);
  });

  it("过期批次报废闭环：废液处置后批次 DISPOSED、库存清零、预警关闭", async () => {
    const scrap = await createScrapWasteForBatch({
      actor: safety,
      batchId: expiredBatchId,
      ip: IP,
    });
    expect(scrap.created).toBe(true);

    await advanceWaste({
      actor: safety,
      wasteId: scrap.id,
      storageLocation: "集成测试危废柜",
      ip: IP,
    });
    await advanceWaste({
      actor: safety,
      wasteId: scrap.id,
      handoverDate: new Date(),
      disposalCompany: "集成测试处置单位",
      receiver: "集成测试接收人",
      ip: IP,
    });
    await advanceWaste({
      actor: safety,
      wasteId: scrap.id,
      disposalMethod: "集成测试焚烧处置",
      disposalDate: new Date(),
      ip: IP,
    });

    const batch = await prisma.batch.findUniqueOrThrow({
      where: { id: expiredBatchId },
      select: {
        status: true,
        availableQuantity: true,
        alerts: { select: { status: true } },
      },
    });
    expect(batch.status).toBe(BatchStatus.DISPOSED);
    expect(Number(batch.availableQuantity)).toBe(0);
    expect(batch.alerts.length).toBeGreaterThan(0);
    expect(batch.alerts.every((alert) => alert.status === AlertStatus.RESOLVED)).toBe(
      true,
    );

    const scrapTransaction = await prisma.inventoryTransaction.findFirst({
      where: {
        batchId: expiredBatchId,
        type: InventoryTxType.SCRAP,
      },
      select: { quantity: true, balanceAfter: true },
    });
    expect(Number(scrapTransaction?.quantity)).toBe(-50);
    expect(Number(scrapTransaction?.balanceAfter)).toBe(0);
  });
});

describe("集成测试错误类型", () => {
  it("业务拒绝统一使用 BusinessError", async () => {
    try {
      await createRequisition({
        actor: student,
        batchId: expiredBatchId,
        quantity: "0.050",
        purpose: "错误类型检查",
        ip: IP,
      });
      throw new Error("应该抛出业务错误");
    } catch (error) {
      expect(error).toBeInstanceOf(BusinessError);
    }
  });
});
