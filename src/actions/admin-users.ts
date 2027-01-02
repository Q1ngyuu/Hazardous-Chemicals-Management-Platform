"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Role, UserStatus } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/rbac";
import { BusinessError } from "@/lib/services/business-error";
import {
  createUser,
  resetUserPassword,
  toggleUserStatus,
} from "@/lib/services/user.service";

export type CreateUserState = {
  error?: string;
  fieldErrors?: {
    username?: string[];
    name?: string[];
    studentNo?: string[];
    role?: string[];
    department?: string[];
    lab?: string[];
    password?: string[];
  };
};

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "用户名至少 3 个字符")
    .max(30, "用户名不能超过 30 个字符")
    .regex(/^[a-zA-Z0-9_]+$/, "用户名只能包含字母、数字和下划线"),
  name: z.string().trim().min(1, "请输入姓名").max(50, "姓名过长"),
  studentNo: z.string().trim().max(30, "学号过长"),
  role: z.enum([
    Role.STUDENT,
    Role.TEACHER,
    Role.SAFETY_OFFICER,
    Role.ADMIN,
  ]),
  department: z.string().trim().max(50, "院系名称过长"),
  lab: z.string().trim().max(50, "实验室名称过长"),
  password: z
    .string()
    .min(6, "初始密码至少 6 位")
    .max(72, "初始密码不能超过 72 位"),
});

const idSchema = z.string().min(1);

const passwordSchema = z
  .string()
  .min(6, "新密码至少 6 位")
  .max(72, "新密码不能超过 72 位");

export async function createUserAction(
  _prevState: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_USER);

  const parsed = createUserSchema.safeParse({
    username: formData.get("username") ?? "",
    name: formData.get("name") ?? "",
    studentNo: formData.get("studentNo") ?? "",
    role: formData.get("role") ?? "",
    department: formData.get("department") ?? "",
    lab: formData.get("lab") ?? "",
    password: formData.get("password") ?? "",
  });

  if (!parsed.success) {
    return {
      error: "请检查新增用户表单",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const data = parsed.data;
  if (data.role === Role.STUDENT && !data.studentNo) {
    return {
      error: "学生账号必须填写学号，学生统一使用学号登录",
      fieldErrors: { studentNo: ["学生账号必须填写学号"] },
    };
  }
  try {
    await createUser({
      actor: admin,
      username: data.username,
      password: data.password,
      name: data.name,
      studentNo: data.studentNo,
      role: data.role,
      department: data.department,
      lab: data.lab,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?message=created");
}

export async function toggleUserStatusAction(formData: FormData): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_USER);
  const parsedId = idSchema.safeParse(formData.get("userId"));
  if (!parsedId.success) {
    redirect("/admin/users?error=invalid");
  }

  let nextStatus: UserStatus;
  try {
    nextStatus = await toggleUserStatus({
      actor: admin,
      userId: parsedId.data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      if (error.message.startsWith("不能停用")) {
        redirect("/admin/users?error=self");
      }
      redirect("/admin/users?error=not-found");
    }
    throw error;
  }

  revalidatePath("/admin/users");
  redirect(
    `/admin/users?message=${nextStatus === UserStatus.DISABLED ? "disabled" : "enabled"}`,
  );
}

export async function resetUserPasswordAction(
  formData: FormData,
): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_USER);
  const parsedId = idSchema.safeParse(formData.get("userId"));
  const parsedPassword = passwordSchema.safeParse(formData.get("newPassword"));

  if (!parsedId.success) {
    redirect("/admin/users?error=invalid");
  }
  if (!parsedPassword.success) {
    redirect("/admin/users?error=password");
  }

  try {
    await resetUserPassword({
      actor: admin,
      userId: parsedId.data,
      newPassword: parsedPassword.data,
      ip: await getAuditIp(),
    });
  } catch (error) {
    if (error instanceof BusinessError) {
      redirect("/admin/users?error=not-found");
    }
    throw error;
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?message=password-reset");
}
