import { headers } from "next/headers";

export async function getAuditIp(): Promise<string> {
  const headerList = await headers();
  const forwardedFor = headerList.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || "127.0.0.1";
  }

  return headerList.get("x-real-ip") ?? "127.0.0.1";
}
