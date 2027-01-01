"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import {
  createChemical,
  toggleChemical,
  updateChemical,
} from "@/lib/services/chemical.service";
import { BusinessError } from "@/lib/services/business-error";
import { chemicalFormSchema } from "@/lib/validators/chemical";

const idSchema = z.string().min(1);

function appendParam(path: string, key: string, value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

function returnPath(formData: FormData, fallback: string): string {
  const value = formData.get("returnTo");
  if (
    typeof value === "string" &&
    (value === "/chemicals" ||
      value.startsWith("/chemicals/") ||
      value.startsWith("/chemicals?"))
  ) {
    return value;
  }
  return fallback;
}

function parseChemicalForm(formData: FormData) {
  return chemicalFormSchema.safeParse(Object.fromEntries(formData));
}

export async function createChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const parsed = parseChemicalForm(formData);
  if (!parsed.success) {
    redirect(
      appendParam(
        "/chemicals/new",
        "error",
        parsed.error.issues[0]?.message ?? "请求参数无效",
      ),
    );
  }
  const data = parsed.data;
  let chemical: { id: string };
  try {
    chemical = await createChemical({
      actor,
      data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(appendParam("/chemicals/new", "error", error.message));
    }
    throw error;
  }

  revalidatePath("/chemicals");
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(`/chemicals/${chemical.id}?message=created`);
}

export async function updateChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const id = idSchema.safeParse(formData.get("chemicalId"));
  if (!id.success) {
    redirect(appendParam("/chemicals", "error", "请求参数无效"));
  }
  const editPath = `/chemicals/${id.data}/edit`;

  const parsed = parseChemicalForm(formData);
  if (!parsed.success) {
    redirect(
      appendParam(
        editPath,
        "error",
        parsed.error.issues[0]?.message ?? "请求参数无效",
      ),
    );
  }
  const data = parsed.data;
  let chemical: { id: string };
  try {
    chemical = await updateChemical({
      actor,
      chemicalId: id.data,
      data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(appendParam(editPath, "error", error.message));
    }
    throw error;
  }

  revalidatePath("/chemicals");
  revalidatePath(`/chemicals/${chemical.id}`);
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  revalidatePath("/dashboard");
  redirect(`/chemicals/${chemical.id}?message=updated`);
}

export async function toggleChemicalAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.CHEMICAL_MANAGE);
  const id = idSchema.safeParse(formData.get("chemicalId"));
  if (!id.success) {
    redirect(appendParam("/chemicals", "error", "请求参数无效"));
  }

  const destination = returnPath(formData, `/chemicals/${id.data}`);
  let nextEnabled: boolean;
  try {
    const result = await toggleChemical({
      actor,
      chemicalId: id.data,
      ip: await getAuditIp(),
    });
    nextEnabled = result.enabled;
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect(appendParam(destination, "error", error.message));
    }
    throw error;
  }

  revalidatePath("/chemicals");
  revalidatePath(`/chemicals/${id.data}`);
  revalidatePath("/batches");
  revalidatePath("/requisitions");
  revalidatePath("/dashboard");
  redirect(
    appendParam(destination, "message", nextEnabled ? "enabled" : "disabled"),
  );
}
