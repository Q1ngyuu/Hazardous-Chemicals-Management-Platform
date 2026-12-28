"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";
import { BusinessError } from "@/lib/services/business-error";
import {
  handleAlert,
  syncWarnings,
} from "@/lib/services/warning.service";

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

  try {
    await handleAlert({
      actor,
      alertId: id.data,
      action: action.data,
      note,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(`/warnings?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }

  revalidatePath("/warnings");
  revalidatePath("/dashboard");
  redirect("/warnings?message=handled");
}

export async function syncWarningsAction(): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const result = await syncWarnings();
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await writeAudit(tx, {
      userId: actor.id,
      userName: actor.name,
      role: actor.role,
      module: "Warning",
      action: AUDIT_ACTIONS.ALERT_SYNC,
      targetType: "Alert",
      targetId: "batch",
      detail: result,
      ip,
    });
  });

  revalidatePath("/warnings");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(
    `/warnings?message=synced&created=${result.created}&locked=${result.locked}`,
  );
}
