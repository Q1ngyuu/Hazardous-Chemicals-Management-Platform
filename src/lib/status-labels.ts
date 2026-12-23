import {
  AlertStatus,
  ApprovalAction,
  BatchStatus,
  InventoryTxType,
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";
import type { ComputedWarningLevel } from "@/lib/domain/warning";

export const REQUISITION_STATUS_LABELS: Record<RequisitionStatus, string> = {
  PENDING_TEACHER: "待教师审批",
  PENDING_SAFETY: "待安全员复核",
  PENDING_ADMIN: "待管理员审批",
  APPROVED: "已通过待领用",
  ISSUED: "已领用待使用",
  USED: "已完成",
  REJECTED: "已驳回",
  CANCELLED: "已取消",
};

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  IN_STOCK: "在库",
  EXHAUSTED: "已耗尽",
  EXPIRED_LOCKED: "过期锁定",
  DISPOSED: "已处置",
};

export const WASTE_STATUS_LABELS: Record<WasteStatus, string> = {
  GENERATED: "已产生",
  TEMP_STORED: "已暂存",
  HANDED_OVER: "已移交",
  DISPOSED: "已处置",
};

export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  OPEN: "待处理",
  ACKNOWLEDGED: "已确认",
  RESOLVED: "已解决",
};

export const APPROVAL_ACTION_LABELS: Record<ApprovalAction, string> = {
  APPROVE: "通过",
  REJECT: "驳回",
};

export const INVENTORY_TX_TYPE_LABELS: Record<InventoryTxType, string> = {
  INBOUND: "入库",
  REQUISITION_OUT: "领用出库",
  RETURN: "回库",
  SCRAP: "报废",
  ADJUST: "库存调整",
};

export const WARNING_LEVEL_LABELS: Record<ComputedWarningLevel, string> = {
  L1: "L1 临期提示",
  L2: "L2 临近过期预警",
  L3: "L3 过期锁定",
  NORMAL: "无预警",
};
