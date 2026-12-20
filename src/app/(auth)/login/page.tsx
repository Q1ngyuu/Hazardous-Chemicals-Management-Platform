import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

import { LoginForm } from "@/components/shared/login-form";

export const metadata: Metadata = {
  title: "登录 | 实验室危险化学品管理平台",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <ShieldCheck className="size-7" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              实验室危险化学品管理平台
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              采购入库 · 领用审批 · 使用登记 · 废液回收 · 过期预警
            </p>
          </div>
        </div>

        <LoginForm />

        <p className="text-center text-xs text-muted-foreground">
          仅限授权人员使用，所有关键操作均会记录审计日志
        </p>
      </div>
    </main>
  );
}
