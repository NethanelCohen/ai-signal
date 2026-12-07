/* Print operational status: recent runs, sources, held items, topic versions. */
import { closeSql, getSql } from "../src/lib/db";

async function main() {
  const sql = getSql();
  const runs = await sql`select trigger, status, started_at, finished_at, error, stats->'published' as published, stats->'held' as held
    from ais.runs order by started_at desc limit 8`;
  console.log("\n== recent runs");
  console.table(runs.map((r) => ({ ...r, started_at: r.started_at?.toISOString?.(), finished_at: r.finished_at?.toISOString?.() })));
  console.log("\n== sources");
  console.table(await sql`select id, status, last_checked_at, last_success_at, consecutive_failures, left(coalesce(last_error,''), 60) as last_error from ais.sources order by id`);
  console.log("\n== updates by status");
  console.table(await sql`select status, enrichment_status, count(*)::int from ais.updates group by 1, 2 order by 1, 2`);
  console.log("\n== held / rejected (latest 20)");
  console.table(await sql`select status, attempts, left(hold_reason, 80) as reason, canonical_url from ais.updates where status in ('held','rejected') order by ingested_at desc limit 20`);
  console.log("\n== topics");
  console.table(await sql`select t.slug, t.status, v.version as live_version,
    (select count(*)::int from ais.topic_versions x where x.topic_id = t.id and x.status = 'held') as held_versions
    from ais.topics t left join ais.topic_versions v on v.id = t.published_version_id order by t.slug`);
  console.log("\n== this week (Asia/Jerusalem)");
  console.table(await sql`select to_char(week_start,'YYYY-MM-DD') as week, count(*)::int from ais.updates where status='published' group by 1 order by 1 desc limit 4`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeSql());
