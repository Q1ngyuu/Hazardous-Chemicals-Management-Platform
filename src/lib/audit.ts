import { headers } from "next/headers";

import { Prisma, type Role } from "@/generated/prisma/client";

export type AuditActor = {
  id: string;
  name: string;
  role: Role;
};

export type AuditInput = {
  actor: AuditActor;
  module: string;
  action: string;
  targetType?: string;
  targetId?: string;
  detail?: Prisma.InputJsonValue;
};

export async function getAuditIp(): Promise<string> {
  const headerList = await headers();
  const forwardedFor = headerList.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || "127.0.0.1";
  }

  return headerList.get("x-real-ip") ?? "127.0.0.1";
}

export function buildAuditData(
  input: AuditInput,
  ip: string,
): Prisma.AuditLogUncheckedCreateInput {
  return {
    userId: input.actor.id,
    userName: input.actor.name,
    role: input.actor.role,
    module: input.module,
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    detail: input.detail ?? Prisma.DbNull,
    ip,
  };
}
