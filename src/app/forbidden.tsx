import Link from "next/link";
import { LockKeyhole } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <div className="max-w-md space-y-5 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <LockKeyhole className="size-7" />
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">403</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            无权访问该页面
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            当前账号缺少访问该页面所需的权限。如需访问，请联系管理员在后台配置角色权限。
          </p>
        </div>
        <Link href="/dashboard" className={buttonVariants()}>
          返回工作台
        </Link>
      </div>
    </main>
  );
}
