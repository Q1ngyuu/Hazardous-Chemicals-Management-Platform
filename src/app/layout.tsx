import type { Metadata } from "next";
import "./globals.css";

import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "实验室危险化学品管理平台",
  description:
    "基于 Next.js 全栈架构的实验室危险化学品全生命周期管理平台",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="font-sans">
      <body>
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
