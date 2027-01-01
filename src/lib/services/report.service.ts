import {
  endOfDay,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";
import { z } from "zod";

import {
  AlertStatus,
  BatchStatus,
  HazardLevel,
  RequisitionStatus,
  WarningLevel,
  WasteStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { HAZARD_LEVELS } from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";

export type ReportType =
  | "inventory"
  | "requisition"
  | "warning"
  | "waste";

export type ReportFilters = {
  startDate: Date | null;
  endDate: Date | null;
  chemicalId: string | null;
  batchId: string | null;
  person: string;
  hazardLevel: HazardLevel | null;
};

export type ReportFilterParams = {
  start?: string;
  end?: string;
  chemicalId?: string;
  batchId?: string;
  person?: string;
  hazardLevel?: string;
};

export type InventoryReportRow = {
  chemicalId: string;
  chemicalCode: string;
  chemicalName: string;
  hazardLevel: HazardLevel;
  unit: string;
  batchCount: number;
  inStockQuantity: string;
  nearExpiryCount: number;
  expiredCount: number;
};

export type RequisitionReportRow = {
  month: string;
  chemicalId: string;
  chemicalName: string;
  unit: string;
  applicationCount: number;
  approvedCount: number;
  issuedQuantity: string;
  rejectedCount: number;
};

export type RequisitionReportSummary = {
  applicationCount: number;
  approvedCount: number;
  issuedQuantity: string;
  rejectedCount: number;
};

export type WarningReportRow = {
  level: WarningLevel;
  open: number;
  acknowledged: number;
  resolved: number;
  total: number;
};

export type WasteReportRow = {
  category: string;
  generated: number;
  tempStored: number;
  handedOver: number;
  disposed: number;
  total: number;
};

export type ReportData = {
  inventory: InventoryReportRow[];
  requisition: {
    rows: RequisitionReportRow[];
    summary: RequisitionReportSummary;
  };
  warning: {
    rows: WarningReportRow[];
    totals: {
      open: number;
      acknowledged: number;
      resolved: number;
      total: number;
    };
  };
  waste: {
    rows: WasteReportRow[];
    totals: {
      generated: number;
      tempStored: number;
      handedOver: number;
      disposed: number;
      total: number;
    };
  };
};

export type ReportFilterOptions = {
  chemicals: Array<{
    id: string;
    code: string;
    name: string;
    hazardLevel: HazardLevel;
  }>;
  batches: Array<{
    id: string;
    batchNo: string;
    chemicalName: string;
  }>;
};

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
});

function monthKey(date: Date): string {
  const parts = MONTH_FORMATTER.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}`;
}

function parseDate(value?: string): Date | null {
  if (!value) {
    return null;
  }
  const date = parseISO(value);
  return isValid(date) ? date : null;
}

function dateRangeFilter(
  startDate: Date | null,
  endDate: Date | null,
): { gte?: Date; lte?: Date } | undefined {
  if (!startDate && !endDate) {
    return undefined;
  }
  return {
    ...(startDate ? { gte: startOfDay(startDate) } : {}),
    ...(endDate ? { lte: endOfDay(endDate) } : {}),
  };
}

const reportFilterSchema = z.object({
  start: z.string().trim().max(10).optional().catch(undefined),
  end: z.string().trim().max(10).optional().catch(undefined),
  chemicalId: z.string().trim().max(100).optional().catch(undefined),
  batchId: z.string().trim().max(100).optional().catch(undefined),
  person: z.string().trim().max(100).optional().catch(undefined),
  hazardLevel: z.enum(HAZARD_LEVELS).optional().catch(undefined),
});

export function parseReportFilters(
  params: ReportFilterParams,
): ReportFilters {
  const data = reportFilterSchema.parse(params);
  return {
    startDate: parseDate(data.start),
    endDate: parseDate(data.end),
    chemicalId: data.chemicalId || null,
    batchId: data.batchId || null,
    person: data.person || "",
    hazardLevel: data.hazardLevel ?? null,
  };
}

export async function getReportFilterOptions(): Promise<ReportFilterOptions> {
  const [chemicals, batches] = await Promise.all([
    prisma.chemical.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        hazardLevel: true,
      },
    }),
    prisma.batch.findMany({
      orderBy: { batchNo: "asc" },
      select: {
        id: true,
        batchNo: true,
        chemical: { select: { name: true } },
      },
    }),
  ]);

  return {
    chemicals,
    batches: batches.map((batch) => ({
      id: batch.id,
      batchNo: batch.batchNo,
      chemicalName: batch.chemical.name,
    })),
  };
}

async function getInventoryReport(
  filters: ReportFilters,
): Promise<InventoryReportRow[]> {
  const batchWhere: Prisma.BatchWhereInput = {};
  if (filters.chemicalId) {
    batchWhere.chemicalId = filters.chemicalId;
  }
  if (filters.batchId) {
    batchWhere.id = filters.batchId;
  }
  if (filters.hazardLevel) {
    batchWhere.chemical = { hazardLevel: filters.hazardLevel };
  }
  if (filters.person) {
    batchWhere.keeper = {
      OR: [
        { name: { contains: filters.person, mode: "insensitive" } },
        { username: { contains: filters.person, mode: "insensitive" } },
      ],
    };
  }
  const inboundRange = dateRangeFilter(filters.startDate, filters.endDate);
  if (inboundRange) {
    batchWhere.inboundDate = inboundRange;
  }

  const [
    batchGroups,
    inStockGroups,
    nearAlerts,
    expiredAlerts,
    expiredLockedBatches,
  ] = await Promise.all([
    prisma.batch.groupBy({
      by: ["chemicalId"],
      where: batchWhere,
      _count: { _all: true },
    }),
    prisma.batch.groupBy({
      by: ["chemicalId"],
      where: { ...batchWhere, status: BatchStatus.IN_STOCK },
      _sum: { availableQuantity: true },
    }),
    prisma.alert.findMany({
      where: {
        batch: batchWhere,
        level: { in: [WarningLevel.L1, WarningLevel.L2] },
      },
      select: {
        batchId: true,
        batch: { select: { chemicalId: true } },
      },
    }),
    prisma.alert.findMany({
      where: {
        batch: batchWhere,
        level: WarningLevel.L3,
      },
      select: {
        batchId: true,
        batch: { select: { chemicalId: true } },
      },
    }),
    prisma.batch.findMany({
      where: { ...batchWhere, status: BatchStatus.EXPIRED_LOCKED },
      select: { id: true, chemicalId: true },
    }),
  ]);

  const chemicalIds = batchGroups.map((group) => group.chemicalId);
  const chemicals = await prisma.chemical.findMany({
    where: { id: { in: chemicalIds } },
    select: {
      id: true,
      code: true,
      name: true,
      hazardLevel: true,
      unit: true,
    },
  });

  const batchCountMap = new Map(
    batchGroups.map((group) => [
      group.chemicalId,
      group._count._all,
    ]),
  );
  const inStockMap = new Map(
    inStockGroups.map((group) => [
      group.chemicalId,
      Number(group._sum.availableQuantity ?? 0),
    ]),
  );
  const nearBatchIds = new Map<string, Set<string>>();
  const expiredBatchIds = new Map<string, Set<string>>();
  const addBatch = (
    map: Map<string, Set<string>>,
    chemicalId: string,
    batchId: string,
  ) => {
    const set = map.get(chemicalId) ?? new Set<string>();
    set.add(batchId);
    map.set(chemicalId, set);
  };
  for (const alert of nearAlerts) {
    addBatch(nearBatchIds, alert.batch.chemicalId, alert.batchId);
  }
  for (const alert of expiredAlerts) {
    addBatch(expiredBatchIds, alert.batch.chemicalId, alert.batchId);
  }
  for (const batch of expiredLockedBatches) {
    addBatch(expiredBatchIds, batch.chemicalId, batch.id);
  }

  return chemicals
    .map((chemical) => ({
      chemicalId: chemical.id,
      chemicalCode: chemical.code,
      chemicalName: chemical.name,
      hazardLevel: chemical.hazardLevel,
      unit: chemical.unit,
      batchCount: batchCountMap.get(chemical.id) ?? 0,
      inStockQuantity: (inStockMap.get(chemical.id) ?? 0).toFixed(3),
      nearExpiryCount: nearBatchIds.get(chemical.id)?.size ?? 0,
      expiredCount: expiredBatchIds.get(chemical.id)?.size ?? 0,
    }))
    .sort((a, b) => a.chemicalName.localeCompare(b.chemicalName, "zh-CN"));
}

async function getRequisitionReport(
  filters: ReportFilters,
): Promise<{
  rows: RequisitionReportRow[];
  summary: RequisitionReportSummary;
}> {
  const where: Prisma.RequisitionWhereInput = {};
  const createdRange = dateRangeFilter(filters.startDate, filters.endDate);
  if (createdRange) {
    where.createdAt = createdRange;
  }
  if (filters.chemicalId) {
    where.chemicalId = filters.chemicalId;
  }
  if (filters.batchId) {
    where.batchId = filters.batchId;
  }
  if (filters.hazardLevel) {
    where.chemical = { hazardLevel: filters.hazardLevel };
  }
  if (filters.person) {
    where.applicant = {
      OR: [
        { name: { contains: filters.person, mode: "insensitive" } },
        { username: { contains: filters.person, mode: "insensitive" } },
      ],
    };
  }

  const [statusGroups, requisitions] = await Promise.all([
    prisma.requisition.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.requisition.findMany({
      where,
      select: {
        quantity: true,
        status: true,
        createdAt: true,
        chemicalId: true,
        chemical: { select: { name: true, unit: true } },
      },
    }),
  ]);

  const statusCount = (status: RequisitionStatus) =>
    statusGroups.find((group) => group.status === status)?._count._all ?? 0;
  const statusQuantity = (status: RequisitionStatus) =>
    Number(
      statusGroups.find((group) => group.status === status)?._sum
        .quantity ?? 0,
    );
  const summary: RequisitionReportSummary = {
    applicationCount: statusGroups.reduce(
      (sum, group) => sum + group._count._all,
      0,
    ),
    approvedCount:
      statusCount(RequisitionStatus.APPROVED) +
      statusCount(RequisitionStatus.ISSUED) +
      statusCount(RequisitionStatus.USED),
    issuedQuantity: (
      statusQuantity(RequisitionStatus.ISSUED) +
      statusQuantity(RequisitionStatus.USED)
    ).toFixed(3),
    rejectedCount: statusCount(RequisitionStatus.REJECTED),
  };

  const grouped = new Map<
    string,
    {
      month: string;
      chemicalId: string;
      chemicalName: string;
      unit: string;
      applicationCount: number;
      approvedCount: number;
      issuedQuantity: number;
      rejectedCount: number;
    }
  >();
  for (const requisition of requisitions) {
    const month = monthKey(requisition.createdAt);
    const key = `${month}|${requisition.chemicalId}`;
    const row =
      grouped.get(key) ??
      {
        month,
        chemicalId: requisition.chemicalId,
        chemicalName: requisition.chemical.name,
        unit: requisition.chemical.unit,
        applicationCount: 0,
        approvedCount: 0,
        issuedQuantity: 0,
        rejectedCount: 0,
      };
    row.applicationCount += 1;
    if (
      requisition.status === RequisitionStatus.APPROVED ||
      requisition.status === RequisitionStatus.ISSUED ||
      requisition.status === RequisitionStatus.USED
    ) {
      row.approvedCount += 1;
    }
    if (
      requisition.status === RequisitionStatus.ISSUED ||
      requisition.status === RequisitionStatus.USED
    ) {
      row.issuedQuantity += Number(requisition.quantity);
    }
    if (requisition.status === RequisitionStatus.REJECTED) {
      row.rejectedCount += 1;
    }
    grouped.set(key, row);
  }

  const rows = [...grouped.values()]
    .map((row) => ({
      ...row,
      issuedQuantity: row.issuedQuantity.toFixed(3),
    }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        a.chemicalName.localeCompare(b.chemicalName, "zh-CN"),
    );
  return { rows, summary };
}

async function getWarningReport(
  filters: ReportFilters,
): Promise<{
  rows: WarningReportRow[];
  totals: {
    open: number;
    acknowledged: number;
    resolved: number;
    total: number;
  };
}> {
  const where: Prisma.AlertWhereInput = {};
  const detectedRange = dateRangeFilter(filters.startDate, filters.endDate);
  if (detectedRange) {
    where.detectedAt = detectedRange;
  }
  const batchWhere: Prisma.BatchWhereInput = {};
  if (filters.chemicalId) {
    batchWhere.chemicalId = filters.chemicalId;
  }
  if (filters.batchId) {
    batchWhere.id = filters.batchId;
  }
  if (filters.hazardLevel) {
    batchWhere.chemical = { hazardLevel: filters.hazardLevel };
  }
  if (filters.person) {
    batchWhere.keeper = {
      OR: [
        { name: { contains: filters.person, mode: "insensitive" } },
        { username: { contains: filters.person, mode: "insensitive" } },
      ],
    };
  }
  if (Object.keys(batchWhere).length > 0) {
    where.batch = batchWhere;
  }

  const groups = await prisma.alert.groupBy({
    by: ["level", "status"],
    where,
    _count: { _all: true },
  });
  const count = (level: WarningLevel, status: AlertStatus) =>
    groups.find(
      (group) => group.level === level && group.status === status,
    )?._count._all ?? 0;
  const levels = [WarningLevel.L1, WarningLevel.L2, WarningLevel.L3];
  const rows = levels.map((level) => {
    const open = count(level, AlertStatus.OPEN);
    const acknowledged = count(level, AlertStatus.ACKNOWLEDGED);
    const resolved = count(level, AlertStatus.RESOLVED);
    return {
      level,
      open,
      acknowledged,
      resolved,
      total: open + acknowledged + resolved,
    };
  });
  const totals = rows.reduce(
    (sum, row) => ({
      open: sum.open + row.open,
      acknowledged: sum.acknowledged + row.acknowledged,
      resolved: sum.resolved + row.resolved,
      total: sum.total + row.total,
    }),
    { open: 0, acknowledged: 0, resolved: 0, total: 0 },
  );
  return { rows, totals };
}

async function getWasteReport(
  filters: ReportFilters,
): Promise<{
  rows: WasteReportRow[];
  totals: {
    generated: number;
    tempStored: number;
    handedOver: number;
    disposed: number;
    total: number;
  };
}> {
  let chemicalName: string | null = null;
  if (filters.chemicalId) {
    const chemical = await prisma.chemical.findUnique({
      where: { id: filters.chemicalId },
      select: { name: true },
    });
    if (!chemical) {
      return {
        rows: [],
        totals: {
          generated: 0,
          tempStored: 0,
          handedOver: 0,
          disposed: 0,
          total: 0,
        },
      };
    }
    chemicalName = chemical.name;
  }

  const and: Prisma.WasteRecordWhereInput[] = [];
  const generationRange = dateRangeFilter(filters.startDate, filters.endDate);
  if (generationRange) {
    and.push({ generationDate: generationRange });
  }
  if (filters.batchId) {
    and.push({ batchId: filters.batchId });
  }
  if (filters.hazardLevel) {
    and.push({ batch: { chemical: { hazardLevel: filters.hazardLevel } } });
  }
  if (chemicalName) {
    and.push({
      OR: [
        { batch: { chemicalId: filters.chemicalId! } },
        {
          chemicalName: {
            contains: chemicalName,
            mode: "insensitive",
          },
        },
      ],
    });
  }
  if (filters.person) {
    and.push({
      OR: [
        {
          handler: {
            OR: [
              { name: { contains: filters.person, mode: "insensitive" } },
              { username: { contains: filters.person, mode: "insensitive" } },
            ],
          },
        },
        {
          creator: {
            OR: [
              { name: { contains: filters.person, mode: "insensitive" } },
              { username: { contains: filters.person, mode: "insensitive" } },
            ],
          },
        },
      ],
    });
  }
  const where: Prisma.WasteRecordWhereInput =
    and.length > 0 ? { AND: and } : {};

  const groups = await prisma.wasteRecord.groupBy({
    by: ["category", "status"],
    where,
    _count: { _all: true },
  });
  const count = (category: string, status: WasteStatus) =>
    groups.find(
      (group) =>
        group.category === category && group.status === status,
    )?._count._all ?? 0;
  const categories = [...new Set(groups.map((group) => group.category))].sort(
    (a, b) => a.localeCompare(b, "zh-CN"),
  );
  const rows = categories.map((category) => {
    const generated = count(category, WasteStatus.GENERATED);
    const tempStored = count(category, WasteStatus.TEMP_STORED);
    const handedOver = count(category, WasteStatus.HANDED_OVER);
    const disposed = count(category, WasteStatus.DISPOSED);
    return {
      category,
      generated,
      tempStored,
      handedOver,
      disposed,
      total: generated + tempStored + handedOver + disposed,
    };
  });
  const totals = rows.reduce(
    (sum, row) => ({
      generated: sum.generated + row.generated,
      tempStored: sum.tempStored + row.tempStored,
      handedOver: sum.handedOver + row.handedOver,
      disposed: sum.disposed + row.disposed,
      total: sum.total + row.total,
    }),
    {
      generated: 0,
      tempStored: 0,
      handedOver: 0,
      disposed: 0,
      total: 0,
    },
  );
  return { rows, totals };
}

export async function getReportData(
  filters: ReportFilters,
): Promise<ReportData> {
  const [inventory, requisition, warning, waste] = await Promise.all([
    getInventoryReport(filters),
    getRequisitionReport(filters),
    getWarningReport(filters),
    getWasteReport(filters),
  ]);
  return { inventory, requisition, warning, waste };
}
