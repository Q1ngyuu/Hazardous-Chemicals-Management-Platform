import { auth } from "@/auth";
import {
  HazardLevel,
  RequisitionStatus,
  Role,
  UserStatus,
  type ApprovalRule,
  type Chemical,
} from "@/generated/prisma/client";
import { statusForApprovalRole } from "@/lib/domain/lifecycle";
import { prisma } from "@/lib/prisma";

/**
 * 权限码常量。运行时角色权限以 Permission + RolePermission 表为准，
 * 这里的默认值用于初始化与配置参考，种子数据也保持同一套权限码。
 */
export const PERMISSIONS = {
  CHEMICAL_READ: "chemical:read",
  CHEMICAL_MANAGE: "chemical:manage",
  BATCH_READ: "batch:read",
  BATCH_INBOUND: "batch:inbound",
  BATCH_MANAGE: "batch:manage",
  REQUISITION_READ: "requisition:read",
  REQUISITION_CREATE: "requisition:create",
  REQUISITION_CANCEL: "requisition:cancel",
  APPROVAL_READ: "approval:read",
  APPROVAL_TEACHER: "approval:teacher",
  APPROVAL_SAFETY: "approval:safety",
  USAGE_READ: "usage:read",
  USAGE_CREATE: "usage:create",
  WASTE_READ: "waste:read",
  WASTE_CREATE: "waste:create",
  WASTE_MANAGE: "waste:manage",
  WARNING_READ: "warning:read",
  WARNING_MANAGE: "warning:manage",
  REPORT_READ: "report:read",
  REPORT_EXPORT: "report:export",
  AUDIT_READ: "audit:read",
  ADMIN_USER: "admin:user",
  ADMIN_ROLE: "admin:role",
  ADMIN_RULE: "admin:rule",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CODE_LIST = Object.values(PERMISSIONS);

export const PERMISSION_MODULE_LABELS: Record<string, string> = {
  Chemical: "化学品管理",
  Batch: "批次库存",
  Requisition: "领用申请",
  Approval: "审批",
  Usage: "使用登记",
  Waste: "废液处置",
  Warning: "预警处置",
  Report: "统计报表",
  Audit: "审计日志",
  Admin: "系统管理",
};

const STUDENT_DEFAULT_PERMISSIONS: PermissionCode[] = [
  PERMISSIONS.CHEMICAL_READ,
  PERMISSIONS.BATCH_READ,
  PERMISSIONS.REQUISITION_READ,
  PERMISSIONS.REQUISITION_CREATE,
  PERMISSIONS.REQUISITION_CANCEL,
  PERMISSIONS.USAGE_READ,
  PERMISSIONS.USAGE_CREATE,
  PERMISSIONS.WASTE_READ,
  PERMISSIONS.WASTE_CREATE,
  PERMISSIONS.WARNING_READ,
];

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, PermissionCode[]> = {
  [Role.STUDENT]: STUDENT_DEFAULT_PERMISSIONS,
  [Role.TEACHER]: [
    ...STUDENT_DEFAULT_PERMISSIONS,
    PERMISSIONS.APPROVAL_READ,
    PERMISSIONS.APPROVAL_TEACHER,
    PERMISSIONS.WARNING_READ,
    PERMISSIONS.REPORT_READ,
  ],
  [Role.SAFETY_OFFICER]: [
    ...STUDENT_DEFAULT_PERMISSIONS,
    PERMISSIONS.CHEMICAL_MANAGE,
    PERMISSIONS.APPROVAL_READ,
    PERMISSIONS.APPROVAL_SAFETY,
    PERMISSIONS.BATCH_INBOUND,
    PERMISSIONS.WARNING_READ,
    PERMISSIONS.WARNING_MANAGE,
    PERMISSIONS.WASTE_MANAGE,
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  [Role.ADMIN]: PERMISSION_CODE_LIST,
};

/**
 * 四类角色的默认菜单路径，仅作为菜单规划的默认参考；
 * 实际菜单按 RolePermission 中对应的读取权限动态渲染。
 */
export const DEFAULT_ROLE_MENUS: Record<Role, string[]> = {
  [Role.STUDENT]: [
    "/dashboard",
    "/chemicals",
    "/batches",
    "/requisitions",
    "/usage",
    "/waste",
    "/warnings",
  ],
  [Role.TEACHER]: [
    "/dashboard",
    "/chemicals",
    "/batches",
    "/requisitions",
    "/approvals",
    "/usage",
    "/waste",
    "/warnings",
    "/reports",
  ],
  [Role.SAFETY_OFFICER]: [
    "/dashboard",
    "/chemicals",
    "/batches",
    "/requisitions",
    "/approvals",
    "/usage",
    "/waste",
    "/warnings",
    "/reports",
    "/audit-logs",
  ],
  [Role.ADMIN]: [
    "/dashboard",
    "/chemicals",
    "/batches",
    "/requisitions",
    "/approvals",
    "/usage",
    "/waste",
    "/warnings",
    "/reports",
    "/audit-logs",
    "/admin",
  ],
};

export const APPROVER_ROLES: Role[] = [
  Role.TEACHER,
  Role.SAFETY_OFFICER,
  Role.ADMIN,
];

export type RbacUser = {
  role: Role;
};

export type RbacActor = RbacUser & {
  id: string;
};

export type ApprovalRuleLike = {
  approverRoles: unknown;
  enabled: boolean;
};

export type ChemicalRbacInfo = Pick<Chemical, "enabled" | "hazardLevel">;

const PERMISSION_CACHE_TTL_MS = 30_000;

type PermissionCacheEntry = {
  codes: Set<string>;
  expiresAt: number;
};

const rolePermissionCache = new Map<Role, PermissionCacheEntry>();

/**
 * 读取角色权限码，进程内缓存 30 秒。
 * 管理员修改 RolePermission 后由写操作调用 invalidateRbacCache() 立即失效。
 */
export async function getRolePermissionCodes(role: Role): Promise<Set<string>> {
  const now = Date.now();
  const cached = rolePermissionCache.get(role);
  if (cached && cached.expiresAt > now) {
    return cached.codes;
  }

  const permissions = await prisma.rolePermission.findMany({
    where: { role },
    select: { permissionCode: true },
  });
  const codes = new Set(permissions.map((item) => item.permissionCode));
  rolePermissionCache.set(role, {
    codes,
    expiresAt: now + PERMISSION_CACHE_TTL_MS,
  });

  return codes;
}

export function invalidateRbacCache(role?: Role): void {
  if (role) {
    rolePermissionCache.delete(role);
    return;
  }
  rolePermissionCache.clear();
}

export async function hasPermission(
  user: RbacUser | null | undefined,
  code: string,
): Promise<boolean> {
  if (!user) {
    return false;
  }

  const codes = await getRolePermissionCodes(user.role);
  return codes.has(code);
}

const ACTION_PERMISSION_MAP: Record<string, Record<string, PermissionCode>> = {
  chemical: {
    read: PERMISSIONS.CHEMICAL_READ,
    manage: PERMISSIONS.CHEMICAL_MANAGE,
  },
  batch: {
    read: PERMISSIONS.BATCH_READ,
    inbound: PERMISSIONS.BATCH_INBOUND,
    manage: PERMISSIONS.BATCH_MANAGE,
  },
  requisition: {
    read: PERMISSIONS.REQUISITION_READ,
    create: PERMISSIONS.REQUISITION_CREATE,
    cancel: PERMISSIONS.REQUISITION_CANCEL,
  },
  approval: {
    read: PERMISSIONS.APPROVAL_READ,
    teacher: PERMISSIONS.APPROVAL_TEACHER,
    safety: PERMISSIONS.APPROVAL_SAFETY,
  },
  usage: {
    read: PERMISSIONS.USAGE_READ,
    create: PERMISSIONS.USAGE_CREATE,
  },
  waste: {
    read: PERMISSIONS.WASTE_READ,
    create: PERMISSIONS.WASTE_CREATE,
    manage: PERMISSIONS.WASTE_MANAGE,
  },
  warning: {
    read: PERMISSIONS.WARNING_READ,
    manage: PERMISSIONS.WARNING_MANAGE,
  },
  report: {
    read: PERMISSIONS.REPORT_READ,
    export: PERMISSIONS.REPORT_EXPORT,
  },
  audit: {
    read: PERMISSIONS.AUDIT_READ,
  },
  user: {
    manage: PERMISSIONS.ADMIN_USER,
  },
  role: {
    manage: PERMISSIONS.ADMIN_ROLE,
  },
  permission: {
    manage: PERMISSIONS.ADMIN_ROLE,
  },
  rule: {
    manage: PERMISSIONS.ADMIN_RULE,
  },
  admin: {
    user: PERMISSIONS.ADMIN_USER,
    role: PERMISSIONS.ADMIN_ROLE,
    rule: PERMISSIONS.ADMIN_RULE,
  },
};

/**
 * 语义化权限判断：can(user, "manage", "chemical") 等价于检查 chemical:manage。
 */
export async function can(
  user: RbacUser | null | undefined,
  action: string,
  resource: string,
): Promise<boolean> {
  const permission = ACTION_PERMISSION_MAP[resource]?.[action];
  if (!permission) {
    return false;
  }

  return hasPermission(user, permission);
}

export function parseApproverRoles(value: unknown): Role[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is Role =>
      item === Role.TEACHER ||
      item === Role.SAFETY_OFFICER ||
      item === Role.ADMIN,
  );
}

/**
 * 纯函数：读取审批规则在指定步骤要求的角色。
 */
export function getApprovalStepRole(
  rule: ApprovalRuleLike,
  step: number,
): Role | null {
  if (!rule.enabled || !Number.isInteger(step) || step < 1) {
    return null;
  }
  return parseApproverRoles(rule.approverRoles)[step - 1] ?? null;
}

/**
 * 纯函数：结合权限码集合判断某角色是否具备审批资格。
 * 用于审批步骤判定与单元测试，不查询数据库。
 */
export function canRoleApprove(
  role: Role,
  permissionCodes: Iterable<string>,
): boolean {
  const codes = new Set(permissionCodes);
  if (role === Role.TEACHER) {
    return codes.has(PERMISSIONS.APPROVAL_TEACHER);
  }
  if (role === Role.SAFETY_OFFICER) {
    return codes.has(PERMISSIONS.APPROVAL_SAFETY);
  }
  if (role === Role.ADMIN) {
    return codes.has(PERMISSIONS.APPROVAL_READ);
  }
  return false;
}

/**
 * 解析某一危化品等级的审批链。规则未启用或未配置时返回空数组。
 */
export async function getApprovalChain(
  hazardLevel: HazardLevel,
): Promise<Role[]> {
  const rule = await prisma.approvalRule.findUnique({
    where: { hazardLevel },
    select: { approverRoles: true, enabled: true },
  });

  if (!rule || !rule.enabled) {
    return [];
  }

  return parseApproverRoles(rule.approverRoles);
}

export function getInitialRequisitionStatus(
  chain: Role[],
): RequisitionStatus {
  if (chain.length === 0) {
    return RequisitionStatus.PENDING_TEACHER;
  }
  return statusForApprovalRole(chain[0]);
}

/**
 * 危化品等级维度：当前用户是否具备对该化学品发起领用的资格。
 * 具体数量是否超额由额度服务结合数量与月度累计继续校验。
 */
async function canRequisitionForUser(
  user: RbacUser,
  chemical: ChemicalRbacInfo,
): Promise<boolean> {
  if (!chemical.enabled) {
    return false;
  }

  if (!(await hasPermission(user, PERMISSIONS.REQUISITION_CREATE))) {
    return false;
  }

  const rule = await prisma.approvalRule.findUnique({
    where: { hazardLevel: chemical.hazardLevel },
    select: { enabled: true },
  });

  // 数量是否超额由领用服务结合 QuotaRule 与本月累计继续校验；
  // 未配置 QuotaRule 时使用默认额度，不在这里直接拒绝。
  return Boolean(rule?.enabled);
}

export async function canRequisition(
  chemical: ChemicalRbacInfo,
): Promise<boolean>;
export async function canRequisition(
  user: RbacUser,
  chemical: ChemicalRbacInfo,
): Promise<boolean>;
export async function canRequisition(
  userOrChemical: RbacUser | ChemicalRbacInfo,
  chemical?: ChemicalRbacInfo,
): Promise<boolean> {
  if (chemical) {
    return canRequisitionForUser(userOrChemical as RbacUser, chemical);
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return false;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true },
  });
  if (!user || user.status !== UserStatus.ACTIVE) {
    return false;
  }

  return canRequisitionForUser(
    { role: user.role },
    userOrChemical as ChemicalRbacInfo,
  );
}

/**
 * 校验用户是否为该审批规则当前步骤的合法审批人。
 * step 从 1 开始，审批链顺序以 ApprovalRule.approverRoles 为准。
 */
export async function canApproveStep(
  rule: ApprovalRuleLike,
  step: number,
  user: RbacUser,
): Promise<boolean> {
  const expectedRole = getApprovalStepRole(rule, step);
  if (!expectedRole || expectedRole !== user.role) {
    return false;
  }
  return canRoleApprove(
    expectedRole,
    await getRolePermissionCodes(user.role),
  );
}

export async function canConfirmIssue(
  user: RbacActor,
  applicantId: string,
): Promise<boolean> {
  if (user.id === applicantId) {
    return true;
  }
  if (user.role === Role.ADMIN) {
    return true;
  }
  if (user.role === Role.SAFETY_OFFICER) {
    return hasPermission(user, PERMISSIONS.APPROVAL_SAFETY);
  }
  return false;
}

export async function canRegisterUsage(
  user: RbacActor,
  applicantId: string,
): Promise<boolean> {
  const eligible =
    user.id === applicantId ||
    user.role === Role.ADMIN ||
    user.role === Role.SAFETY_OFFICER;
  if (!eligible) {
    return false;
  }
  return hasPermission(user, PERMISSIONS.USAGE_CREATE);
}

export function canViewAllWaste(user: RbacActor): boolean {
  return (
    user.role === Role.TEACHER ||
    user.role === Role.SAFETY_OFFICER ||
    user.role === Role.ADMIN
  );
}

export function canViewWasteRecord(
  user: RbacActor,
  waste: {
    createdById: string | null;
    requisitionApplicantId?: string | null;
  },
): boolean {
  if (canViewAllWaste(user)) {
    return true;
  }
  return (
    waste.createdById === user.id ||
    waste.requisitionApplicantId === user.id
  );
}

/**
 * 绑定当前用户的 RBAC 上下文，便于以 canRequisition(chemical) 这种单参数方式调用。
 */
export function createRbac(user: RbacUser) {
  return {
    hasPermission: (code: string) => hasPermission(user, code),
    can: (action: string, resource: string) => can(user, action, resource),
    canRequisition: (chemical: ChemicalRbacInfo) =>
      canRequisition(user, chemical),
    canApproveStep: (rule: ApprovalRuleLike, step: number) =>
      canApproveStep(rule, step, user),
  };
}

export type ApprovalRuleRecord = Pick<
  ApprovalRule,
  "id" | "hazardLevel" | "approverRoles" | "enabled"
>;
