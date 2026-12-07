/* Apply SQL migrations in db/migrations in order. Idempotent: applied files are recorded. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { closeSql, getSql } from "../src/lib/db";

export async function migrate(dir = join(process.cwd(), "db/migrations"), quiet = false) {
  const sql = getSql();
  await sql`create schema if not exists ais`;
  await sql`create table if not exists ais._migrations (name text primary key, applied_at timestamptz not null default now())`;
  await sql`alter table ais._migrations enable row level security`;
  const applied = new Set((await sql<{ name: string }[]>`select name from ais._migrations`).map((r) => r.name));
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    if (applied.has(f)) continue;
    const body = readFileSync(join(dir, f), "utf8");
    const done = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(424242)`; // concurrent deploys: one applies, the other sees it applied
      const [already] = await tx`select 1 from ais._migrations where name = ${f}`;
      if (already) return false;
      await tx.unsafe(body);
      await tx`insert into ais._migrations (name) values (${f})`;
      return true;
    });
    if (done && !quiet) console.log(`applied ${f}`);
  }
  if (!quiet) console.log("migrations up to date");
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  migrate()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => closeSql());
}
