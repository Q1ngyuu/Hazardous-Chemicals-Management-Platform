import { UserStatus } from "@/generated/prisma/client";

/**
 * 会话是否仍然有效：账号存在、已启用，且 JWT 中的会话版本与数据库一致。
 * 管理员停用账号或重置密码时递增 sessionVersion，使旧会话立即失效。
 */
export function isSessionCurrent(
  user: { status: UserStatus; sessionVersion: number } | null,
  sessionVersion: number | undefined,
): boolean {
  return (
    user !== null &&
    user.status === UserStatus.ACTIVE &&
    user.sessionVersion === (sessionVersion ?? 0)
  );
}
