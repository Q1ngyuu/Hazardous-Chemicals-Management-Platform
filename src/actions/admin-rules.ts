"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { HazardLevel, Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { HAZARD_LEVELS } from "@/lib/hazard-labels";
import { PERMISSIONS } from "@/lib/rbac";
import {
  saveApprovalRules,
  saveQuotaRules,
} from "@/lib/services/rule.service";
import { BusinessError } from "@/lib/services/business-error";

const ROLES = Object.values(Role);
const approverRoleSchema = z.enum([
  Role.TEACHER,
  Role.SAFETY_OFFICER,
  Role.ADMIN,
]);
const approvalFormSchema = z.record(
  z.string(),
  z.union([approverRoleSchema, z.literal("")]).optional(),
);
const amountSchema = z
  .string()
  .trim()
  .max(20, "额度长度不能超过 20 个字符")
  .regex(/^\d+(\.\d{1,3})?$/, "额度必须是最多三位小数的非负数");
const quotaFormSchema = z.record(z.string(), amountSchema);

export async function saveApprovalRulesAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_RULE);
  const parsed = approvalFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect("/admin/rules?error=chain");
  }

  const rules: Array<{ hazardLevel: HazardLevel; roles: Role[] }> = [];
  for (const hazardLevel of HAZARD_LEVELS) {
    const first = parsed.data[`step1_${hazardLevel}`];
    const second = parsed.data[`step2_${hazardLevel}`];
    if (!first) {
      redirect("/admin/rules?error=chain");
    }
    const roles: Role[] = [first];
    if (second) {
      if (second === first) {
        redirect("/admin/rules?error=chain");
      }
      roles.push(second);
    }
    rules.push({ hazardLevel, roles });
  }

  const ip = await getAuditIp();
  try {
    await saveApprovalRules({ actor: admin, rules, ip });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(`/admin/rules?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }

  revalidatePath("/admin/rules");
  redirect("/admin/rules?message=approval-saved");
}

export async function saveQuotaRulesAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_RULE);
  const parsed = quotaFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect("/admin/rules?error=quota");
  }

  const quotaValues = new Map<string, { maxPerRequest: string; maxPerMonth: string }>();
  for (const hazardLevel of HAZARD_LEVELS) {
    for (const role of ROLES) {
      const maxPerRequest = parsed.data[`maxPerRequest_${hazardLevel}_${role}`];
      const maxPerMonth = parsed.data[`maxPerMonth_${hazardLevel}_${role}`];
      if (!maxPerRequest || !maxPerMonth) {
        redirect("/admin/rules?error=quota");
      }
      quotaValues.set(`${hazardLevel}:${role}`, {
        maxPerRequest: Number(maxPerRequest).toFixed(3),
        maxPerMonth: Number(maxPerMonth).toFixed(3),
      });
    }
  }

  const ip = await getAuditIp();
  try {
    await saveQuotaRules({
      actor: admin,
      rules: [...quotaValues].map(([key, values]) => {
        const [hazardLevel, role] = key.split(":") as [
          HazardLevel,
          Role,
        ];
        return { hazardLevel, role, ...values };
      }),
      ip,
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(`/admin/rules?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }

  revalidatePath("/admin/rules");
  redirect("/admin/rules?message=quota-saved");
}
