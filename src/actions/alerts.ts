"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AlertStatus } from "@/generated/prisma/client";
import { buildAuditData, getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";

const handleSchema = z.enum(["ACK", "RESOLVE"]);
const idSchema = z.string().min(1);

export async function handleAlertAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const id = idSchema.safeParse(formData.get("alertId"));
  const action = handleSchema.safeParse(formData.get("action"));
  if (!id.success || !action.success) {
    redirect("/warnings?error=请求参数无效");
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

  const nextStatus =
    action.data === "ACK" ? AlertStatus.ACKNOWLEDGED : AlertStatus.RESOLVED;
  const note =
    typeof formData.get("note") === "string"
      ? String(formData.get("note")).trim() || null
      : null;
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
            action.data === "ACK" ? "确认预警" : "处理预警",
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
