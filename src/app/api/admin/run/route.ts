import { isAuthorized } from "@/lib/server/auth";
import { isDbConfigured } from "@/lib/db";
import { runOnce } from "@/lib/server/run-once";

export const maxDuration = 300;

/**
 * Protected manual run (testing / recovery).
 *   curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://<site>/api/admin/run
 *   optional: ?source=openai-news (repeatable) to limit ingestion to specific sources
 */
export async function POST(req: Request) {
  if (!isAuthorized(req, "ADMIN_TOKEN", "CRON_SECRET")) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ error: "database not configured" }, { status: 503 });
  const sources = new URL(req.url).searchParams.getAll("source").filter((s) => /^[a-z0-9-]+$/.test(s));
  const result = await runOnce("manual", sources.length ? sources : undefined);
  return Response.json(result, { status: result.status === "failed" ? 500 : 200 });
}
