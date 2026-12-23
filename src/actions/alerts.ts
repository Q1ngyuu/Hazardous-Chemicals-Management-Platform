"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  AlertStatus,
  WarningLevel,
} from "@/generated/prisma/client";
import { buildAuditData, getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import { syncWarnings } from "@/lib/services/warning.service";

const handleSchema = z.enum(["ACK", "RESOLVE"]);
const idSchema = z.string().min(1);

export async function handleAlertAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const id = idSchema.safeParse(formData.get("alertId"));
  const action = handleSchema.safeParse(formData.get("action"));
  if (!id.success || !action.success) {
    redirect("/warnings?error=请求参数无效");
  }

  const note =
    typeof formData.get("note") === "string"
      ? String(formData.get("note")).trim()
      : "";
  if (!note) {
    redirect(
      `/warnings?error=${encodeURIComponent(
        action.data === "ACK" ? "请填写确认备注" : "请填写处理说明",
      )}`,
    );
  }

  const alert = await prisma.alert.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      status: true,
      level: true,
      batch: {
        select: { batchNo: true, chemical: { select: { name: true } } },
      },
    },
  });
  if (!alert) {
    redirect("/warnings?error=预警记录不存在");
  }
  if (alert.status === AlertStatus.RESOLVED) {
    redirect("/warnings?error=该预警已解决");
  }
  if (
    action.data === "ACK" &&
    alert.status !== AlertStatus.OPEN
  ) {
    redirect("/warnings?error=该预警已确认，无需重复确认");
  }
  if (
    action.data === "RESOLVE" &&
    alert.level === WarningLevel.L3
  ) {
    redirect(
      "/warnings?error=L3 过期批次需通过过期批次处置流程关闭，不能在预警页直接解决",
    );
  }

  const nextStatus =
    action.data === "ACK" ? AlertStatus.ACKNOWLEDGED : AlertStatus.RESOLVED;
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await tx.alert.update({
      where: { id: alert.id },
      data: {
        status: nextStatus,
        handledBy: actor.id,
        handledAt: new Date(),
        note,
      },
    });
    await tx.auditLog.create({
      data: buildAuditData(
        {
          actor,
          module: "Warning",
          action:
            action.data === "ACK" ? "确认预警" : "解决预警",
          targetType: "Alert",
          targetId: alert.id,
          detail: {
            level: alert.level,
            batchNo: alert.batch.batchNo,
            chemical: alert.batch.chemical.name,
            status: nextStatus,
            note,
          },
        },
        ip,
      ),
    });
  });

  revalidatePath("/warnings");
  revalidatePath("/dashboard");
  redirect("/warnings?message=handled");
}

export async function syncWarningsAction(): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const result = await syncWarnings();
  const ip = await getAuditIp();

  await prisma.auditLog.create({
    data: buildAuditData(
      {
        actor,
        module: "Warning",
        action: "同步预警",
        targetType: "Alert",
        targetId: "batch",
        detail: result,
      },
      ip,
    ),
  });

  revalidatePath("/warnings");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(
    `/warnings?message=synced&created=${result.created}&locked=${result.locked}`,
  );
}
