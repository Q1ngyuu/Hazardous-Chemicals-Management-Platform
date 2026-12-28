"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Role, UserStatus } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac";
import {
  AUDIT_ACTIONS,
  writeAudit,
} from "@/lib/services/audit.service";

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
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { username: data.username },
        ...(data.studentNo ? [{ studentNo: data.studentNo }] : []),
      ],
    },
    select: { username: true, studentNo: true },
  });

  if (existing) {
    if (existing.username === data.username) {
      return {
        error: "用户名已存在",
        fieldErrors: { username: ["该用户名已被使用"] },
      };
    }
    return {
      error: "学号已存在",
      fieldErrors: { studentNo: ["该学号已被使用"] },
    };
  }

  const passwordHash = await hash(data.password, 10);
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        username: data.username,
        passwordHash,
        name: data.name,
        studentNo: data.studentNo || null,
        role: data.role,
        department: data.department || null,
        lab: data.lab || null,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action: AUDIT_ACTIONS.USER_CREATE,
      targetType: "User",
      targetId: created.id,
      detail: {
        username: data.username,
        name: data.name,
        role: data.role,
        studentNo: data.studentNo || null,
      },
      ip,
    });
  });

  revalidatePath("/admin/users");
  redirect("/admin/users?message=created");
}

export async function toggleUserStatusAction(formData: FormData): Promise<void> {
  const admin = await requirePermission(PERMISSIONS.ADMIN_USER);
  const parsedId = idSchema.safeParse(formData.get("userId"));
  if (!parsedId.success) {
    redirect("/admin/users?error=invalid");
  }

  const target = await prisma.user.findUnique({
    where: { id: parsedId.data },
    select: {
      id: true,
      username: true,
      name: true,
      status: true,
    },
  });

  if (!target) {
    redirect("/admin/users?error=not-found");
  }

  if (target.id === admin.id) {
    redirect("/admin/users?error=self");
  }

  const nextStatus =
    target.status === UserStatus.ACTIVE
      ? UserStatus.DISABLED
      : UserStatus.ACTIVE;
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        status: nextStatus,
        ...(nextStatus === UserStatus.DISABLED
          ? { sessionVersion: { increment: 1 } }
          : {}),
      },
    });

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action:
        nextStatus === UserStatus.DISABLED
          ? AUDIT_ACTIONS.USER_DISABLE
          : AUDIT_ACTIONS.USER_ENABLE,
      targetType: "User",
      targetId: target.id,
      detail: {
        username: target.username,
        name: target.name,
        status: nextStatus,
      },
      ip,
    });
  });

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

  const target = await prisma.user.findUnique({
    where: { id: parsedId.data },
    select: { id: true, username: true, name: true },
  });

  if (!target) {
    redirect("/admin/users?error=not-found");
  }

  const passwordHash = await hash(parsedPassword.data, 10);
  const ip = await getAuditIp();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
      },
    });

    await writeAudit(tx, {
      userId: admin.id,
      userName: admin.name,
      role: admin.role,
      module: "Admin",
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET,
      targetType: "User",
      targetId: target.id,
      detail: {
        username: target.username,
        name: target.name,
      },
      ip,
    });
  });

  revalidatePath("/admin/users");
  redirect("/admin/users?message=password-reset");
}
