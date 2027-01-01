import {
  Prisma,
  type Role,
} from "@/generated/prisma/client";

export const AUDIT_ACTIONS = {
  REQUISITION_SUBMIT: "提交领用申请",
  REQUISITION_WITHDRAW: "撤回领用申请",
  REQUISITION_ISSUE: "确认领用出库",
  USAGE_REGISTER: "提交使用登记",
  APPROVAL_APPROVE: "审批通过",
  APPROVAL_REJECT: "审批驳回",
  WASTE_REGISTER: "废液登记",
  WASTE_TEMP_STORE: "废液暂存",
  WASTE_HANDOVER: "废液移交",
  WASTE_DISPOSE: "废液处置",
  WASTE_SCRAP_CREATE: "创建过期批次报废记录",
  BATCH_SCRAP: "过期批次报废处置",
  BATCH_INBOUND: "批次入库",
  BATCH_ADJUST: "库存调整",
  CHEMICAL_CREATE: "新增化学品",
  CHEMICAL_UPDATE: "编辑化学品",
  CHEMICAL_ENABLE: "启用化学品",
  CHEMICAL_DISABLE: "停用化学品",
  ALERT_ACK: "确认预警",
  ALERT_RESOLVE: "解决预警",
  ALERT_SYNC: "同步预警",
  USER_CREATE: "新增用户",
  USER_PASSWORD_RESET: "重置用户密码",
  USER_ENABLE: "启用用户",
  USER_DISABLE: "停用用户",
  PERMISSION_UPDATE: "更新角色权限",
  APPROVAL_RULE_UPDATE: "更新审批链",
  QUOTA_RULE_UPDATE: "更新额度规则",
  REPORT_EXPORT: "导出报表",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export type WriteAuditInput = {
  userId: string | null;
  userName: string;
  role: Role;
  module: string;
  action: AuditAction | string;
  targetType?: string | null;
  targetId?: string | null;
  detail?: Prisma.InputJsonValue | null;
  ip?: string | null;
};

export async function writeAudit(
  tx: Prisma.TransactionClient,
  input: WriteAuditInput,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: input.userId ?? null,
      userName: input.userName,
      role: input.role,
      module: input.module,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      detail: input.detail ?? Prisma.DbNull,
      ip: input.ip ?? null,
    },
  });
}
