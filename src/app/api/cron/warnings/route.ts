import { Role } from "@/generated/prisma/client";
import { getAuditIp } from "@/lib/audit";
import { runWarningSync } from "@/lib/services/warning.service";

function unauthorized() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return unauthorized();
  }
  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${secret}`) {
    return unauthorized();
  }

  const result = await runWarningSync({
    actor: {
      id: null,
      name: "系统定时任务",
      role: Role.SAFETY_OFFICER,
    },
    source: "cron",
    ip: await getAuditIp(),
  });
  return Response.json(result);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
