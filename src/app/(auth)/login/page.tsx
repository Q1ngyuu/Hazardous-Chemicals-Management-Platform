import type { Metadata } from "next";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";

import { LoginForm } from "@/components/shared/login-form";

export const metadata: Metadata = {
  title: "登录 | 实验室危险化学品管理平台",
};

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 sm:px-6 lg:justify-end lg:px-16 xl:px-24">
      <Image
        src="/images/login-bg.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="absolute inset-0 -z-20 object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/60 via-slate-900/25 to-slate-950/75" />

      <div className="w-full max-w-md space-y-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-white/15 text-white shadow-lg shadow-slate-950/20 ring-1 ring-white/40 backdrop-blur-sm">
            <ShieldCheck className="size-7" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm">
              实验室危险化学品管理平台
            </h1>
            <p className="mt-1 text-sm text-white/80">
              采购入库 · 领用审批 · 使用登记 · 废液回收 · 过期预警
            </p>
          </div>
        </div>

        <LoginForm />

        <p className="text-center text-xs text-white/75">
          仅限授权人员使用，所有关键操作均会记录审计日志
        </p>
      </div>
    </main>
  );
}
