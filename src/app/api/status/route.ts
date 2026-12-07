import { connection } from "next/server";
import { getSql, isDbConfigured, readOnly } from "@/lib/db";
import { isAuthorized } from "@/lib/server/auth";

/**
 * Public: last source check, last run, published counts.
 * With `Authorization: Bearer $ADMIN_TOKEN`: also recent runs, per-source status and held items.
 */
export async function GET(req: Request) {
  await connection();
  if (!isDbConfigured()) return Response.json({ ok: false, error: "database not configured" }, { status: 503 });
  const pub = await readOnly(async (sql) => {
    const [status] = await sql`select * from ais.public_status`;
    const [counts] = await sql`select
      (select count(*)::int from ais.updates) as published_updates,
      (select count(*)::int from ais.topics) as published_topics,
      (select count(*)::int from ais.evaluations) as published_evaluations`;
    return { ...status, ...counts };
  });
  if (!isAuthorized(req, "ADMIN_TOKEN", "CRON_SECRET")) return Response.json({ ok: true, ...pub }, { headers: { "cache-control": "no-store" } });

  const sql = getSql();
  const runs = await sql`select id, trigger, status, started_at, finished_at, error, stats from ais.runs order by started_at desc limit 10`;
  const sources = await sql`select id, status, last_checked_at, last_success_at, last_error, consecutive_failures from ais.sources order by id`;
  const held = await sql`select status, hold_reason, canonical_url, attempts, next_attempt_at from ais.updates
    where status in ('held','rejected') order by ingested_at desc limit 50`;
  const heldTopics = await sql`select t.slug, v.version, v.hold_reason from ais.topic_versions v join ais.topics t on t.id = v.topic_id where v.status = 'held'`;
  const enrichment = await sql`select enrichment_status, count(*)::int from ais.updates where status = 'published' group by 1`;
  return Response.json({ ok: true, ...pub, runs, sources, held, heldTopics, enrichment }, { headers: { "cache-control": "no-store" } });
}
