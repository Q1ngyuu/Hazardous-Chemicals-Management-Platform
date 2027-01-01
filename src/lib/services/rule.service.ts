import { HazardLevel, Role } from "@/generated/prisma/client";
import { HAZARD_LEVELS } from "@/lib/hazard-labels";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import { ROLE_LABELS } from "@/lib/role-labels";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";

export type AdminRuleActor = {
  id: string;
  name: string;
  role: Role;
};

export type ApprovalRuleInput = {
  hazardLevel: HazardLevel;
  roles: Role[];
};

export type QuotaRuleInput = {
  hazardLevel: HazardLevel;
  role: Role;
  maxPerRequest: string;
  maxPerMonth: string;
};

const ROLES = Object.values(Role);
const APPROVER_ROLES = new Set<Role>([
  Role.TEACHER,
  Role.SAFETY_OFFICER,
  Role.ADMIN,
]);

async function requireRuleManager(actor: AdminRuleActor): Promise<void> {
  if (!(await hasPermission(actor, PERMISSIONS.ADMIN_RULE))) {
    throw new BusinessError("当前账号没有审批与额度规则配置权限");
  }
}

export async function saveApprovalRules(input: {
  actor: AdminRuleActor;
  rules: ApprovalRuleInput[];
  ip: string;
}): Promise<void> {
  await requireRuleManager(input.actor);
  if (input.rules.length !== HAZARD_LEVELS.length) {
    throw new BusinessError("必须为每个危险等级配置审批链");
  }
  for (const rule of input.rules) {
    if (rule.roles.length === 0 || rule.roles.length > 2) {
      throw new BusinessError("审批链必须包含 1～2 个审批角色");
    }
    for (const role of rule.roles) {
      if (!APPROVER_ROLES.has(role)) {
        throw new BusinessError("审批角色只能为教师、安全员或管理员");
      }
    }
    if (new Set(rule.roles).size !== rule.roles.length) {
      throw new BusinessError("审批链不能重复配置同一角色");
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const rule of input.rules) {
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
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action: AUDIT_ACTIONS.APPROVAL_RULE_UPDATE,
      targetType: "ApprovalRule",
      targetId: "all",
      detail: {
        rules: Object.fromEntries(
          input.rules.map((rule) => [rule.hazardLevel, rule.roles]),
        ),
      },
      ip: input.ip,
    });
  });
}

function parseQuotaAmount(value: string, label: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 999_999_999.999) {
    throw new BusinessError(`${label}必须为非负且不超过 999999999.999`);
  }
  return amount;
}

export async function saveQuotaRules(input: {
  actor: AdminRuleActor;
  rules: QuotaRuleInput[];
  ip: string;
}): Promise<void> {
  await requireRuleManager(input.actor);
  if (input.rules.length !== HAZARD_LEVELS.length * ROLES.length) {
    throw new BusinessError("必须为每个危险等级与角色配置额度");
  }

  const quotaValues = new Map<string, { maxPerRequest: string; maxPerMonth: string }>();
  for (const rule of input.rules) {
    parseQuotaAmount(rule.maxPerRequest, "单次额度");
    parseQuotaAmount(rule.maxPerMonth, "月度额度");
    quotaValues.set(`${rule.hazardLevel}:${rule.role}`, {
      maxPerRequest: Number(rule.maxPerRequest).toFixed(3),
      maxPerMonth: Number(rule.maxPerMonth).toFixed(3),
    });
  }

  // 普通级 ≥ 管制级 ≥ 高危级，高危级额度更严。
  for (const role of ROLES) {
    const normal = quotaValues.get(`${HazardLevel.NORMAL}:${role}`);
    const controlled = quotaValues.get(`${HazardLevel.CONTROLLED}:${role}`);
    const highRisk = quotaValues.get(`${HazardLevel.HIGH_RISK}:${role}`);
    if (!normal || !controlled || !highRisk) {
      throw new BusinessError("额度配置不完整");
    }
    const ordered =
      Number(controlled.maxPerRequest) <= Number(normal.maxPerRequest) &&
      Number(highRisk.maxPerRequest) <= Number(controlled.maxPerRequest) &&
      Number(controlled.maxPerMonth) <= Number(normal.maxPerMonth) &&
      Number(highRisk.maxPerMonth) <= Number(controlled.maxPerMonth);
    if (!ordered) {
      throw new BusinessError("额度必须满足普通级 ≥ 管制级 ≥ 高危级");
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const rule of input.rules) {
      const values = quotaValues.get(`${rule.hazardLevel}:${rule.role}`);
      if (!values) {
        continue;
      }
      await tx.quotaRule.upsert({
        where: {
          hazardLevel_role: {
            hazardLevel: rule.hazardLevel,
            role: rule.role,
          },
        },
        update: {
          maxPerRequest: values.maxPerRequest,
          maxPerMonth: values.maxPerMonth,
        },
        create: {
          hazardLevel: rule.hazardLevel,
          role: rule.role,
          maxPerRequest: values.maxPerRequest,
          maxPerMonth: values.maxPerMonth,
        },
      });
    }

    await writeAudit(tx, {
      userId: input.actor.id,
      userName: input.actor.name,
      role: input.actor.role,
      module: "Admin",
      action: AUDIT_ACTIONS.QUOTA_RULE_UPDATE,
      targetType: "QuotaRule",
      targetId: "all",
      detail: {
        quotas: Object.fromEntries(quotaValues),
      },
      ip: input.ip,
    });
  });
}
