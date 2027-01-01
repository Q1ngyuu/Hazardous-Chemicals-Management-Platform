"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // 只记录摘要，不向浏览器控制台输出错误堆栈或业务数据。
    console.error("页面加载失败", error.digest ?? "");
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 rounded-xl border bg-background p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlert className="size-6" />
      </div>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">页面加载失败</h1>
        <p className="text-sm text-muted-foreground">
          请稍后重试；若问题持续存在，请联系管理员查看服务端日志。
        </p>
      </div>
      <Button type="button" variant="outline" onClick={reset}>
        <RotateCcw className="size-4" />
        重新加载
      </Button>
    </div>
  );
}
