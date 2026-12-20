import type { Role } from "@/generated/prisma/client";

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "学生",
  TEACHER: "教师",
  SAFETY_OFFICER: "安全员",
  ADMIN: "管理员",
};
