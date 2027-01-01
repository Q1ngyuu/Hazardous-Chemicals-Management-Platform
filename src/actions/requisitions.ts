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

const quantitySchema = z
  .string()
  .trim()
  .max(20)
  .regex(/^\d+(\.\d{1,3})?$/, "领用数量必须是最多三位小数的非负数");
const createSchema = z.object({
  batchId: z.string().trim().min(1).max(100),
  quantity: quantitySchema,
  purpose: z.string().trim().min(1, "请填写领用用途").max(500, "领用用途不能超过 500 个字符"),
  projectName: z.string().trim().max(200).optional(),
  expectedReturnDate: z.string().trim().max(10).optional(),
});
const approvalSchema = z.object({
  comment: z.string().trim().max(500, "审批意见不能超过 500 个字符").optional(),
});
const usageSchema = z.object({
  requisitionId: z.string().trim().min(1),
  usedQuantity: z
    .string()
    .trim()
    .max(20)
    .regex(/^\d+(\.\d{1,3})?$/, "实际使用量必须是最多三位小数的非负数"),
  usageDate: z.string().trim().min(1).max(10),
  remark: z.string().trim().max(500, "使用备注不能超过 500 个字符").optional(),
});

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

function parseDateField(value: string): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T23:59:59`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createRequisitionAction(formData: FormData): Promise<void> {
  const actor = await requirePermission(PERMISSIONS.REQUISITION_CREATE);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(
      `/requisitions/new?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const data = parsed.data;
  const expectedReturnDate = parseDateField(data.expectedReturnDate ?? "");
  if (data.expectedReturnDate && !expectedReturnDate) {
    redirect("/requisitions/new?error=预计归还日期格式无效");
  }

  let requisition: { id: string };
  try {
    requisition = await createRequisition({
      actor,
      batchId: data.batchId,
      quantity: data.quantity,
      purpose: data.purpose,
      projectName: data.projectName || null,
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
  const parsedComment = approvalSchema.safeParse({
    comment: formData.get("comment") ?? undefined,
  });
  if (!id.success || !action.success || !parsedComment.success) {
    return { error: "请求参数无效" };
  }

  try {
    await processApproval({
      actor,
      requisitionId: id.data,
      action: action.data,
      comment: parsedComment.data.comment || null,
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
  const parsed = usageSchema.safeParse(Object.fromEntries(formData));
  const returnTo = resolveReturnTo(formData.get("returnTo"), "/usage");
  if (!parsed.success) {
    redirect(
      `${returnTo}?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "请求参数无效",
      )}`,
    );
  }
  const usageDate = parseDateField(parsed.data.usageDate);
  if (!usageDate) {
    redirect(`${returnTo}?error=使用日期格式无效`);
  }

  try {
    await registerUsage({
      actor,
      requisitionId: parsed.data.requisitionId,
      usedQuantity: parsed.data.usedQuantity,
      usageDate,
      remark: parsed.data.remark || null,
      ip: await getAuditIp(),
    });
  } catch (error) {
    redirect(
      `${returnTo}?error=${encodeURIComponent(errorMessage(error))}`,
    );
  }

  revalidatePath("/usage");
  revalidatePath("/requisitions");
  revalidatePath(`/requisitions/${parsed.data.requisitionId}`);
  revalidatePath("/batches");
  revalidatePath("/dashboard");
  redirect(`${returnTo}?message=used`);
}
