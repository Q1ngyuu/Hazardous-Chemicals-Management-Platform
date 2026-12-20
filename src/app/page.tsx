import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <div className="max-w-xl space-y-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <ShieldCheck className="size-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            实验室危险化学品管理平台
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">
            覆盖采购入库、领用审批、使用登记、废液回收与过期预警的全生命周期管理，
            实现来源可循、使用可见、去向可溯、状态可控。
          </p>
        </div>
        <Link href="/login" className={buttonVariants({ size: "lg" })}>
          进入登录
        </Link>
      </div>
    </main>
  );
}
