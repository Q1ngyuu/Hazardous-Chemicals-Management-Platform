"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { ApprovalAction } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission, requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import {
  BusinessError,
  cancelRequisition,
  createRequisition,
  issueRequisition,
  processApproval,
  registerUsage,
} from "@/lib/services/requisition";

const idSchema = z.string().min(1);
const actionSchema = z.enum([ApprovalAction.APPROVE, ApprovalAction.REJECT]);

export type ApprovalActionState = {
  error: string | null;
};

function errorMessage(error: unknown): string {
  return error instanceof BusinessError ? error.message : "操作失败，请稍后重试";
}

function resolveReturnTo(
  value: FormDataEntryValue | null,
  fallback: string,
): string {
  if (value === "/approvals" || value === "/usage") {
    return value;
  }
  if (
    typeof value === "string" &&
    /^\/requisitions\/[^/?#]+$/.test(value)
  ) {
    return value;
  }
  return fallback;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function parseDateField(value: string): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T23:59:59`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createRequisitionAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.REQUISITION_CREATE);
  const expectedReturnRaw = field(formData, "expectedReturnDate");
  const expectedReturnDate = parseDateField(expectedReturnRaw);
  if (expectedReturnRaw && !expectedReturnDate) {
    redirect("/requisitions/new?error=预计归还日期格式无效");
  }

  let requisition: { id: string };
  try {
    requisition = await createRequisition({
      actor,
      batchId: field(formData, "batchId"),
      quantity: field(formData, "quantity"),
      purpose: field(formData, "purpose"),
      projectName: field(formData, "projectName") || null,
      expectedReturnDate,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `/requisitions/new?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${requisition.id}`);
  revalidatePath("/dashboard");
  redirect(`/requisitions/${requisition.id}?message=created`);
}

export async function cancelRequisitionAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.REQUISITION_CANCEL);
  const id = idSchema.safeParse(formData.get("requisitionId"));
  if (!id.success) {
    redirect("/requisitions?error=请求参数无效");
  }

  try {
    await cancelRequisition({
      actor,
      requisitionId: id.data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `/requisitions/${id.data}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${id.data}`);
  revalidatePath("/approvals");
  revalidatePath("/dashboard");
  redirect(`/requisitions/${id.data}?message=cancelled`);
}

export async function processApprovalAction(
  prevState: ApprovalActionState,
  formData: FormData,
): Promise<ApprovalActionState> {
  void prevState;
  const actor = await requirePermission(PERMISSIONS.APPROVAL_READ);
  const id = idSchema.safeParse(formData.get("requisitionId"));
  const action = actionSchema.safeParse(formData.get("action"));
  if (!id.success || !action.success) {
    return { error: "请求参数无效" };
  }

  try {
    await processApproval({
      actor,
      requisitionId: id.data,
      action: action.data,
      comment: field(formData, "comment") || null,
      ip: await getAuditIp(),
    });
  } catch (error) {
    return { error: errorMessage(error) };
  }

  revalidatePath("/approvals");
  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${id.data}`);
  revalidatePath("/dashboard");

  if (action.data === ApprovalAction.REJECT) {
    redirect("/approvals?message=rejected");
  }
  redirect("/approvals?message=approved");
}

export async function issueRequisitionAction(formData: FormData): Promise<void> {
  const actor = await requireUser();
  const id = idSchema.safeParse(formData.get("requisitionId"));
  const returnTo = resolveReturnTo(formData.get("returnTo"), "/approvals");
  if (!id.success) {
    redirect(`${returnTo}?error=请求参数无效`);
  }

  try {
    await issueRequisition({
      actor,
      requisitionId: id.data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `${returnTo}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/approvals");
  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${id.data}`);
  revalidatePath("/batches");
  revalidatePath("/usage");
  revalidatePath("/dashboard");
  redirect(`${returnTo}?message=issued`);
}

export async function registerUsageAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.USAGE_CREATE);
  const id = idSchema.safeParse(formData.get("requisitionId"));
  const returnTo = resolveReturnTo(formData.get("returnTo"), "/usage");
  const usageDate = parseDateField(field(formData, "usageDate"));
  if (!id.success || !usageDate) {
    redirect(`${returnTo}?error=请求参数无效`);
  }

  try {
    await registerUsage({
      actor,
      requisitionId: id.data,
      usedQuantity: field(formData, "usedQuantity"),
      usageDate,
      remark: field(formData, "remark") || null,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `${returnTo}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/usage");
  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${id.data}`);
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(`${returnTo}?message=used`);
}
