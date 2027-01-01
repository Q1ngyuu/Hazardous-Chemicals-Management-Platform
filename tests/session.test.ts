import { describe, expect, it } from "vitest";

import { UserStatus } from "@/generated/prisma/client";
import { isSessionCurrent } from "@/lib/domain/session";

describe("会话有效性", () => {
  it("启用且版本一致时有效", () => {
    expect(
      isSessionCurrent(
        { status: UserStatus.ACTIVE, sessionVersion: 3 },
        3,
      ),
    ).toBe(true);
  });

  it("账号被停用后旧会话失效", () => {
    expect(
      isSessionCurrent(
        { status: UserStatus.DISABLED, sessionVersion: 3 },
        3,
      ),
    ).toBe(false);
  });

  it("重置密码递增版本后旧会话失效", () => {
    expect(
      isSessionCurrent(
        { status: UserStatus.ACTIVE, sessionVersion: 4 },
        3,
      ),
    ).toBe(false);
  });

  it("用户不存在或版本缺失时失效", () => {
    expect(isSessionCurrent(null, 0)).toBe(false);
    expect(
      isSessionCurrent(
        { status: UserStatus.ACTIVE, sessionVersion: 0 },
        undefined,
      ),
    ).toBe(true);
    expect(
      isSessionCurrent(
        { status: UserStatus.ACTIVE, sessionVersion: 1 },
        undefined,
      ),
    ).toBe(false);
  });
});
