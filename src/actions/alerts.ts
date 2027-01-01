"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import { BusinessError } from "@/lib/services/business-error";
import {
  handleAlert,
  runWarningSync,
} from "@/lib/services/warning.service";

const handleSchema = z.enum(["ACK", "RESOLVE"]);
const idSchema = z.string().min(1);
const noteSchema = z
  .string()
  .trim()
  .min(1, "请填写处理说明")
  .max(500, "处理说明不能超过 500 个字符");

export async function handleAlertAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const id = idSchema.safeParse(formData.get("alertId"));
  const action = handleSchema.safeParse(formData.get("action"));
  if (!id.success || !action.success) {
    redirect("/warnings?error=请求参数无效");
  }

  const parsedNote = noteSchema.safeParse(formData.get("note") ?? "");
  if (!parsedNote.success) {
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
      note: parsedNote.data,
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

export async function syncWarningsAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.WARNING_MANAGE);
  const returnTo =
    formData.get("returnTo") === "dashboard" ? "dashboard" : "warnings";
  const result = await runWarningSync({
    actor,
    source: "manual",
    ip: await getAuditIp(),
  });

  revalidatePath("/warnings");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  const params = new URLSearchParams({
    message: "synced",
    scanned: String(result.scanned),
    created: String(result.created),
    updated: String(result.updated),
    locked: String(result.locked),
  });
  redirect(
    `${returnTo === "dashboard" ? "/dashboard" : "/warnings"}?${params.toString()}`,
  );
}
