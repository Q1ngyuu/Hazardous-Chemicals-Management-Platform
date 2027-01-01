import {
  AlertStatus,
  BatchStatus,
  type HazardLevel,
  RequisitionStatus,
  WasteStatus,
} from "@/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import type { ComputedWarningLevel } from "@/lib/domain/warning";
import { HAZARD_LEVEL_LABELS } from "@/lib/hazard-labels";
import {
  ALERT_STATUS_LABELS,
  BATCH_STATUS_LABELS,
  REQUISITION_STATUS_LABELS,
  WARNING_LEVEL_LABELS,
  WASTE_STATUS_LABELS,
} from "@/lib/status-labels";
import { cn } from "@/lib/utils";

const REQUISITION_CLASS: Record<RequisitionStatus, string> = {
  PENDING_TEACHER:
    "border-amber-500/30 bg-amber-500/10 text-amber-700",
  PENDING_SAFETY:
    "border-amber-500/30 bg-amber-500/10 text-amber-700",
  PENDING_ADMIN:
    "border-amber-500/30 bg-amber-500/10 text-amber-700",
  APPROVED: "border-blue-500/30 bg-blue-500/10 text-blue-700",
  ISSUED: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700",
  USED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
  REJECTED: "border-red-500/30 bg-red-500/10 text-red-700",
  CANCELLED: "border-slate-500/30 bg-slate-500/10 text-slate-700",
};

const BATCH_CLASS: Record<BatchStatus, string> = {
  IN_STOCK: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
  EXHAUSTED: "border-slate-500/30 bg-slate-500/10 text-slate-700",
  EXPIRED_LOCKED: "border-red-500/30 bg-red-500/10 text-red-700",
  DISPOSED: "border-slate-500/30 bg-slate-500/10 text-slate-700",
};

const WASTE_CLASS: Record<WasteStatus, string> = {
  GENERATED: "border-slate-500/30 bg-slate-500/10 text-slate-700",
  TEMP_STORED: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  HANDED_OVER: "border-blue-500/30 bg-blue-500/10 text-blue-700",
  DISPOSED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
};

const LEVEL_CLASS: Record<ComputedWarningLevel, string> = {
  NORMAL: "border-slate-500/30 bg-slate-500/10 text-slate-700",
  L1: "border-blue-500/30 bg-blue-500/10 text-blue-700",
  L2: "border-orange-500/30 bg-orange-500/10 text-orange-700",
  L3: "border-red-500/30 bg-red-500/10 text-red-700",
};

const ALERT_CLASS: Record<AlertStatus, string> = {
  OPEN: "border-red-500/30 bg-red-500/10 text-red-700",
  ACKNOWLEDGED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700",
  RESOLVED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
};

const HAZARD_CLASS: Record<HazardLevel, string> = {
  NORMAL: "border-blue-500/30 bg-blue-500/10 text-blue-700",
  CONTROLLED:
    "border-orange-500/30 bg-orange-500/10 text-orange-700",
  HIGH_RISK: "border-red-500/30 bg-red-500/10 text-red-700",
};

function badgeClass(className?: string) {
  return cn("font-medium", className);
}

export function RequisitionStatusBadge({
  status,
  className,
}: {
  status: RequisitionStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(REQUISITION_CLASS[status], className))}
    >
      {REQUISITION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function BatchStatusBadge({
  status,
  className,
}: {
  status: BatchStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(BATCH_CLASS[status], className))}
    >
      {BATCH_STATUS_LABELS[status]}
    </Badge>
  );
}

export function WasteStatusBadge({
  status,
  className,
}: {
  status: WasteStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(WASTE_CLASS[status], className))}
    >
      {WASTE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function AlertLevelBadge({
  level,
  className,
}: {
  level: ComputedWarningLevel;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(LEVEL_CLASS[level], className))}
    >
      {WARNING_LEVEL_LABELS[level]}
    </Badge>
  );
}

export function AlertStatusBadge({
  status,
  className,
}: {
  status: AlertStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(ALERT_CLASS[status], className))}
    >
      {ALERT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function HazardLevelBadge({
  level,
  className,
}: {
  level: HazardLevel;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={badgeClass(cn(HAZARD_CLASS[level], className))}
    >
      {HAZARD_LEVEL_LABELS[level]}
    </Badge>
  );
}
