import { isAuthorized } from "@/lib/server/auth";
import { isDbConfigured } from "@/lib/db";
import { runOnce } from "@/lib/server/run-once";

export const maxDuration = 300;

/** Daily scheduled run. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  if (!isAuthorized(req, "CRON_SECRET")) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ error: "database not configured" }, { status: 503 });
  const result = await runOnce("cron");
  return Response.json(result, { status: result.status === "failed" ? 500 : 200 });
}
