import { endOfMonth, startOfMonth } from "date-fns";

import {
  HazardLevel,
  RequisitionStatus,
  type Prisma,
  type PrismaClient,
} from "@/generated/prisma/client";
import type { ResolvedQuota } from "@/lib/domain/quota";
import { BusinessError } from "@/lib/services/business-error";

type QuotaClient = Prisma.TransactionClient | PrismaClient;

function monthlyWhere(input: {
  applicantId: string;
  hazardLevel: HazardLevel;
  now: Date;
  excludeRequisitionId?: string;
}): Prisma.RequisitionWhereInput {
  return {
    applicantId: input.applicantId,
    chemical: { hazardLevel: input.hazardLevel },
    createdAt: {
      gte: startOfMonth(input.now),
      lte: endOfMonth(input.now),
    },
    status: {
      notIn: [RequisitionStatus.REJECTED, RequisitionStatus.CANCELLED],
    },
    ...(input.excludeRequisitionId
      ? { id: { not: input.excludeRequisitionId } }
      : {}),
  };
}

export async function getMonthlyUsedQuantity(
  client: QuotaClient,
  input: {
    applicantId: string;
    hazardLevel: HazardLevel;
    now: Date;
    excludeRequisitionId?: string;
  },
): Promise<number> {
  const aggregate = await client.requisition.aggregate({
    where: monthlyWhere(input),
    _sum: { quantity: true },
  });
  return Number(aggregate._sum.quantity ?? 0);
}

export async function getMonthlyUsedByHazardLevel(
  client: QuotaClient,
  input: {
    applicantId: string;
    now: Date;
    excludeRequisitionId?: string;
  },
): Promise<Record<HazardLevel, number>> {
  const rows = await client.requisition.findMany({
    where: {
      applicantId: input.applicantId,
      createdAt: {
        gte: startOfMonth(input.now),
        lte: endOfMonth(input.now),
      },
      status: {
        notIn: [
          RequisitionStatus.REJECTED,
          RequisitionStatus.CANCELLED,
        ],
      },
      ...(input.excludeRequisitionId
        ? { id: { not: input.excludeRequisitionId } }
        : {}),
    },
    select: {
      quantity: true,
      chemical: { select: { hazardLevel: true } },
    },
  });
  const used = Object.fromEntries(
    Object.values(HazardLevel).map((level) => [level, 0]),
  ) as Record<HazardLevel, number>;
  for (const row of rows) {
    used[row.chemical.hazardLevel] += Number(row.quantity);
  }
  return used;
}

export function assertQuotaForRequest(input: {
  quantity: number;
  usedThisMonth: number;
  quota: ResolvedQuota;
  unit: string;
}): void {
  if (input.quantity > input.quota.maxPerRequest) {
    throw new BusinessError(
      input.quota.isDefault
        ? `未配置额度规则，按默认单次额度 ${input.quota.maxPerRequest.toFixed(3)} ${input.unit} 校验，本次申请超限`
        : `超过该等级的单次领用额度（上限 ${input.quota.maxPerRequest.toFixed(3)} ${input.unit}）`,
    );
  }
  if (
    input.usedThisMonth + input.quantity >
    input.quota.maxPerMonth
  ) {
    throw new BusinessError(
      input.quota.isDefault
        ? `未配置额度规则，按默认月度额度 ${input.quota.maxPerMonth.toFixed(3)} ${input.unit} 校验，本月已用 ${input.usedThisMonth.toFixed(3)}，本次申请超限`
        : `超过该等级的月度领用额度（本月已用 ${input.usedThisMonth.toFixed(3)}，上限 ${input.quota.maxPerMonth.toFixed(3)} ${input.unit}）`,
    );
  }
}
