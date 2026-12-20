import { LogOut } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth";
import { logout } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/role-labels";

export function Topbar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur md:px-6">
      <p className="truncate text-sm font-semibold md:hidden">
        实验室危险化学品管理平台
      </p>

      <div className="ml-auto flex items-center gap-3">
        <div className="text-right leading-tight">
          <p className="text-sm font-medium">{user.name}</p>
          <p className="text-xs text-muted-foreground">@{user.username}</p>
        </div>
        <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
        <form action={logout}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut />
            退出登录
          </Button>
        </form>
      </div>
    </header>
  );
}
