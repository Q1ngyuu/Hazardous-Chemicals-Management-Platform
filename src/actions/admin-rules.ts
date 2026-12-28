"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { HazardLevel, Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { HAZARD_LEVELS } from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";

const ROLES = Object.values(Role);

function isApproverRole(value: unknown): value is Role {
  return (
    value === Role.TEACHER ||
    value === Role.SAFETY_OFFICER ||
    value === Role.ADMIN
  );
}

function parseAmount(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 999_999_999.999) {
    return null;
  }

  return amount.toFixed(3);
}

export async function saveApprovalRulesAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_RULE);
  const rules: Array<{ hazardLevel: HazardLevel; roles: Role[] }> = [];

  for (const hazardLevel of HAZARD_LEVELS) {
    const first = formData.get(`step1_${hazardLevel}`);
    const second = formData.get(`step2_${hazardLevel}`);

    if (!isApproverRole(first)) {
      redirect("/admin/rules?error=chain");
    }

    const roles: Role[] = [first];
    if (typeof second === "string" && second !== "") {
      if (!isApproverRole(second) || second === first) {
        redirect("/admin/rules?error=chain");
      }
      roles.push(second);
    }

    rules.push({ hazardLevel, roles });
  }

  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    for (const rule of rules) {
      const remark = rule.roles
        .map((role) => ROLE_LABELS[role])
        .join(" → ");

      await tx.approvalRule.upsert({
        where: { hazardLevel: rule.hazardLevel },
        update: {
          approverRoles: rule.roles,
          remark,
          enabled: true,
        },
        create: {
          hazardLevel: rule.hazardLevel,
          approverRoles: rule.roles,
          remark,
          enabled: true,
        },
      });
    }

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action: AUDIT_ACTIONS.APPROVAL_RULE_UPDATE,
      targetType: "ApprovalRule",
      targetId: "all",
      detail: {
        rules: Object.fromEntries(
          rules.map((rule) => [rule.hazardLevel, rule.roles]),
        ),
      },
      ip,
    });
  });

  revalidatePath("/admin/rules");
  redirect("/admin/rules?message=approval-saved");
}

export async function saveQuotaRulesAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_RULE);
  const quotaValues = new Map<string, { maxPerRequest: string; maxPerMonth: string }>();

  for (const hazardLevel of HAZARD_LEVELS) {
    for (const role of ROLES) {
      const maxPerRequest = parseAmount(
        formData.get(`maxPerRequest_${hazardLevel}_${role}`),
      );
      const maxPerMonth = parseAmount(
        formData.get(`maxPerMonth_${hazardLevel}_${role}`),
      );

      if (!maxPerRequest || !maxPerMonth) {
        redirect("/admin/rules?error=quota");
      }

      quotaValues.set(`${hazardLevel}:${role}`, {
        maxPerRequest,
        maxPerMonth,
      });
    }
  }

  // 维持核心设计：普通级 ≥ 管制级 ≥ 高危级，高危级额度更严。
  for (const role of ROLES) {
    const normal = quotaValues.get(`${HazardLevel.NORMAL}:${role}`);
    const controlled = quotaValues.get(`${HazardLevel.CONTROLLED}:${role}`);
    const highRisk = quotaValues.get(`${HazardLevel.HIGH_RISK}:${role}`);
    if (!normal || !controlled || !highRisk) {
      redirect("/admin/rules?error=quota");
    }

    const ordered =
      Number(controlled.maxPerRequest) <= Number(normal.maxPerRequest) &&
      Number(highRisk.maxPerRequest) <= Number(controlled.maxPerRequest) &&
      Number(controlled.maxPerMonth) <= Number(normal.maxPerMonth) &&
      Number(highRisk.maxPerMonth) <= Number(controlled.maxPerMonth);
    if (!ordered) {
      redirect("/admin/rules?error=quota-order");
    }
  }

  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    for (const hazardLevel of HAZARD_LEVELS) {
      for (const role of ROLES) {
        const values = quotaValues.get(`${hazardLevel}:${role}`);
        if (!values) {
          continue;
        }

        await tx.quotaRule.upsert({
          where: {
            hazardLevel_role: {
              hazardLevel,
              role,
            },
          },
          update: {
            maxPerRequest: values.maxPerRequest,
            maxPerMonth: values.maxPerMonth,
          },
          create: {
            hazardLevel,
            role,
            maxPerRequest: values.maxPerRequest,
            maxPerMonth: values.maxPerMonth,
          },
        });
      }
    }

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action: AUDIT_ACTIONS.QUOTA_RULE_UPDATE,
      targetType: "QuotaRule",
      targetId: "all",
      detail: {
        quotas: Object.fromEntries(quotaValues),
      },
      ip,
    });
  });

  revalidatePath("/admin/rules");
  redirect("/admin/rules?message=quota-saved");
}
