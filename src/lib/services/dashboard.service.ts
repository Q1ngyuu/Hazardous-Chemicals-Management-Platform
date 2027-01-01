import { endOfDay, startOfDay } from "date-fns";

import {
  AlertStatus,
  BatchStatus,
  RequisitionStatus,
  Role,
  WasteStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  listApprovalTodos,
  type ApprovalTodoItem,
} from "@/lib/services/requisition-query.service";
import {
  getLatestWarningScan,
  type WarningScanSummary,
} from "@/lib/services/warning.service";

export type DashboardUser = {
  id: string;
  role: Role;
};

export type DashboardRequisitionItem = {
  id: string;
  requisitionNo: string;
  chemicalName: string;
  batchNo: string;
  quantity: string;
  unit: string;
  status: RequisitionStatus;
  updatedAt: Date;
  createdAt: Date;
  applicantName?: string;
};

export type DashboardWarningItem = {
  id: string;
  level: "L1" | "L2" | "L3";
  status: AlertStatus;
  message: string;
  batchNo: string;
  chemicalName: string;
  availableQuantity: string;
  unit: string;
  expiryDate: Date;
};

export type DashboardUsageItem = {
  id: string;
  requisitionNo: string;
  applicantName: string;
  chemicalName: string;
  usedQuantity: string;
  returnedQuantity: string;
  unit: string;
  usageDate: Date;
};

export type DashboardWasteItem = {
  id: string;
  wasteNo: string;
  chemicalName: string;
  category: string;
  quantity: string;
  unit: string;
  status: WasteStatus;
  createdAt: Date;
};

export type DashboardBatchItem = {
  id: string;
  batchNo: string;
  chemicalName: string;
  expiryDate: Date;
  availableQuantity: string;
  unit: string;
};

export type DashboardAuditItem = {
  id: string;
  module: string;
  action: string;
  userName: string;
  createdAt: Date;
};

export type StudentDashboardData = {
  role: typeof Role.STUDENT;
  counts: {
    pendingApproval: number;
    pendingIssue: number;
    pendingUsage: number;
    relatedWarnings: number;
  };
  pendingRequisitions: DashboardRequisitionItem[];
  recentRequisitions: DashboardRequisitionItem[];
  warnings: DashboardWarningItem[];
};

export type TeacherDashboardData = {
  role: typeof Role.TEACHER;
  counts: {
    pendingApprovals: number;
    ownRequisitions: number;
  };
  todos: ApprovalTodoItem[];
  ownRequisitions: DashboardRequisitionItem[];
  studentUsage: DashboardUsageItem[];
};

export type SafetyDashboardData = {
  role: typeof Role.SAFETY_OFFICER;
  counts: {
    pendingApprovals: number;
    openAlerts: number;
    l1Alerts: number;
    l2Alerts: number;
    l3Alerts: number;
    pendingWaste: number;
    expiredLockedBatches: number;
  };
  todos: ApprovalTodoItem[];
  pendingWaste: DashboardWasteItem[];
  expiredBatches: DashboardBatchItem[];
  lastWarningScan: WarningScanSummary | null;
};

export type AdminDashboardData = {
  role: typeof Role.ADMIN;
  counts: {
    users: number;
    chemicals: number;
    inStockBatches: number;
    openAlerts: number;
    todayOperations: number;
  };
  recentAuditLogs: DashboardAuditItem[];
  lastWarningScan: WarningScanSummary | null;
};

export type DashboardData =
  | StudentDashboardData
  | TeacherDashboardData
  | SafetyDashboardData
  | AdminDashboardData;

const PENDING_REQUISITION_STATUSES = [
  RequisitionStatus.PENDING_TEACHER,
  RequisitionStatus.PENDING_SAFETY,
  RequisitionStatus.PENDING_ADMIN,
] as const;

function requisitionSelect() {
  return {
    id: true,
    requisitionNo: true,
    quantity: true,
    unit: true,
    status: true,
    createdAt: true,
    updatedAt: true,
    applicant: { select: { name: true } },
    chemical: { select: { name: true } },
    batch: { select: { batchNo: true } },
  } as const;
}

function mapRequisition(
  requisition: {
    id: string;
    requisitionNo: string;
    quantity: { toFixed: (digits: number) => string };
    unit: string;
    status: RequisitionStatus;
    createdAt: Date;
    updatedAt: Date;
    applicant: { name: string };
    chemical: { name: string };
    batch: { batchNo: string };
  },
): DashboardRequisitionItem {
  return {
    id: requisition.id,
    requisitionNo: requisition.requisitionNo,
    chemicalName: requisition.chemical.name,
    batchNo: requisition.batch.batchNo,
    quantity: requisition.quantity.toFixed(3),
    unit: requisition.unit,
    status: requisition.status,
    updatedAt: requisition.updatedAt,
    createdAt: requisition.createdAt,
    applicantName: requisition.applicant.name,
  };
}

async function getStudentDashboard(
  user: DashboardUser,
): Promise<StudentDashboardData> {
  const relatedWarningWhere = {
    status: { not: AlertStatus.RESOLVED },
    batch: {
      requisitions: {
        some: { applicantId: user.id },
      },
    },
  };

  const [
    pendingApproval,
    pendingIssue,
    pendingUsage,
    relatedWarnings,
    pendingRequisitions,
    recentRequisitions,
    warnings,
  ] = await Promise.all([
    prisma.requisition.count({
      where: {
        applicantId: user.id,
        status: { in: [...PENDING_REQUISITION_STATUSES] },
      },
    }),
    prisma.requisition.count({
      where: {
        applicantId: user.id,
        status: RequisitionStatus.APPROVED,
      },
    }),
    prisma.requisition.count({
      where: {
        applicantId: user.id,
        status: RequisitionStatus.ISSUED,
      },
    }),
    prisma.alert.count({ where: relatedWarningWhere }),
    prisma.requisition.findMany({
      where: {
        applicantId: user.id,
        status: {
          in: [
            ...PENDING_REQUISITION_STATUSES,
            RequisitionStatus.APPROVED,
            RequisitionStatus.ISSUED,
          ],
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: requisitionSelect(),
    }),
    prisma.requisition.findMany({
      where: { applicantId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: requisitionSelect(),
    }),
    prisma.alert.findMany({
      where: relatedWarningWhere,
      orderBy: { detectedAt: "desc" },
      take: 5,
      select: {
        id: true,
        level: true,
        status: true,
        message: true,
        batch: {
          select: {
            batchNo: true,
            availableQuantity: true,
            unit: true,
            expiryDate: true,
            chemical: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  return {
    role: Role.STUDENT,
    counts: {
      pendingApproval,
      pendingIssue,
      pendingUsage,
      relatedWarnings,
    },
    pendingRequisitions: pendingRequisitions.map(mapRequisition),
    recentRequisitions: recentRequisitions.map(mapRequisition),
    warnings: warnings.map((warning) => ({
      id: warning.id,
      level: warning.level,
      status: warning.status,
      message: warning.message,
      batchNo: warning.batch.batchNo,
      chemicalName: warning.batch.chemical.name,
      availableQuantity: warning.batch.availableQuantity.toFixed(3),
      unit: warning.batch.unit,
      expiryDate: warning.batch.expiryDate,
    })),
  };
}

async function getTeacherDashboard(
  user: DashboardUser,
): Promise<TeacherDashboardData> {
  const [todos, ownRequisitionsCount, ownRequisitions, studentUsage] =
    await Promise.all([
      listApprovalTodos({ id: user.id, role: Role.TEACHER }),
      prisma.requisition.count({
        where: { applicantId: user.id },
      }),
      prisma.requisition.findMany({
        where: { applicantId: user.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: requisitionSelect(),
      }),
      prisma.usageRecord.findMany({
        where: {
          requisition: {
            applicant: { role: Role.STUDENT },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          usedQuantity: true,
          returnedQuantity: true,
          usageDate: true,
          requisition: {
            select: {
              requisitionNo: true,
              unit: true,
              chemical: { select: { name: true } },
              applicant: { select: { name: true } },
            },
          },
        },
      }),
    ]);

  return {
    role: Role.TEACHER,
    counts: {
      pendingApprovals: todos.length,
      ownRequisitions: ownRequisitionsCount,
    },
    todos,
    ownRequisitions: ownRequisitions.map(mapRequisition),
    studentUsage: studentUsage.map((usage) => ({
      id: usage.id,
      requisitionNo: usage.requisition.requisitionNo,
      applicantName: usage.requisition.applicant.name,
      chemicalName: usage.requisition.chemical.name,
      usedQuantity: usage.usedQuantity.toFixed(3),
      returnedQuantity: usage.returnedQuantity.toFixed(3),
      unit: usage.requisition.unit,
      usageDate: usage.usageDate,
    })),
  };
}

async function getSafetyDashboard(
  user: DashboardUser,
): Promise<SafetyDashboardData> {
  const [
    todos,
    alertCounts,
    pendingWasteCount,
    expiredCount,
    pendingWaste,
    expiredBatches,
    lastWarningScan,
  ] = await Promise.all([
      listApprovalTodos({ id: user.id, role: Role.SAFETY_OFFICER }),
      prisma.alert.groupBy({
        by: ["level"],
        where: { status: AlertStatus.OPEN },
        _count: { _all: true },
      }),
      prisma.wasteRecord.count({
        where: { status: { not: WasteStatus.DISPOSED } },
      }),
      prisma.batch.count({
        where: { status: BatchStatus.EXPIRED_LOCKED },
      }),
      prisma.wasteRecord.findMany({
        where: { status: { not: WasteStatus.DISPOSED } },
        orderBy: { createdAt: "desc" },
        take: 5,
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
      }),
      prisma.batch.findMany({
        where: { status: BatchStatus.EXPIRED_LOCKED },
        orderBy: { expiryDate: "asc" },
        take: 5,
        select: {
          id: true,
          batchNo: true,
          expiryDate: true,
          availableQuantity: true,
          unit: true,
          chemical: { select: { name: true } },
        },
      }),
      getLatestWarningScan(),
    ]);

  const countFor = (level: "L1" | "L2" | "L3") =>
    alertCounts.find((item) => item.level === level)?._count._all ?? 0;
  const l1Alerts = countFor("L1");
  const l2Alerts = countFor("L2");
  const l3Alerts = countFor("L3");

  return {
    role: Role.SAFETY_OFFICER,
    counts: {
      pendingApprovals: todos.length,
      openAlerts: l1Alerts + l2Alerts + l3Alerts,
      l1Alerts,
      l2Alerts,
      l3Alerts,
      pendingWaste: pendingWasteCount,
      expiredLockedBatches: expiredCount,
    },
    todos,
    pendingWaste: pendingWaste.map((waste) => ({
      id: waste.id,
      wasteNo: waste.wasteNo,
      chemicalName: waste.chemicalName,
      category: waste.category,
      quantity: waste.quantity.toFixed(3),
      unit: waste.unit,
      status: waste.status,
      createdAt: waste.createdAt,
    })),
    expiredBatches: expiredBatches.map((batch) => ({
      id: batch.id,
      batchNo: batch.batchNo,
      chemicalName: batch.chemical.name,
      expiryDate: batch.expiryDate,
      availableQuantity: batch.availableQuantity.toFixed(3),
      unit: batch.unit,
    })),
    lastWarningScan,
  };
}

async function getAdminDashboard(): Promise<AdminDashboardData> {
  const now = new Date();
  const [
    users,
    chemicals,
    inStockBatches,
    openAlerts,
    todayOperations,
    recentAuditLogs,
    lastWarningScan,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.chemical.count(),
    prisma.batch.count({ where: { status: BatchStatus.IN_STOCK } }),
    prisma.alert.count({ where: { status: AlertStatus.OPEN } }),
    prisma.auditLog.count({
      where: {
        createdAt: {
          gte: startOfDay(now),
          lte: endOfDay(now),
        },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        module: true,
        action: true,
        userName: true,
        createdAt: true,
      },
    }),
    getLatestWarningScan(),
  ]);

  return {
    role: Role.ADMIN,
    counts: {
      users,
      chemicals,
      inStockBatches,
      openAlerts,
      todayOperations,
    },
    recentAuditLogs,
    lastWarningScan,
  };
}

export async function getDashboardData(
  user: DashboardUser,
): Promise<DashboardData> {
  switch (user.role) {
    case Role.STUDENT:
      return getStudentDashboard(user);
    case Role.TEACHER:
      return getTeacherDashboard(user);
    case Role.SAFETY_OFFICER:
      return getSafetyDashboard(user);
    case Role.ADMIN:
      return getAdminDashboard();
  }
}
