export { auth as proxy } from "@/auth";

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/chemicals/:path*",
    "/batches/:path*",
    "/requisitions/:path*",
    "/approvals/:path*",
    "/usage/:path*",
    "/waste/:path*",
    "/warnings/:path*",
    "/reports/:path*",
    "/audit-logs/:path*",
    "/admin/:path*",
  ],
};
