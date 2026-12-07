import { connection } from "next/server";
import { getSql, isDbConfigured } from "@/lib/db";
import { sha256 } from "@/pipeline/normalize";
import { localDateParts } from "@/lib/week";

/** Anonymous "tool opened" beacon. Stores slug + day + a per-day hashed visitor key only. */
export async function POST(req: Request) {
  await connection();
  if (!isDbConfigured()) return new Response(null, { status: 204 });
  let body: unknown;
  try {
    body = JSON.parse((await req.text()).slice(0, 500));
  } catch {
    return new Response(null, { status: 400 });
  }
  const { slug, vid } = (body ?? {}) as { slug?: unknown; vid?: unknown };
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug) || typeof vid !== "string" || !/^[0-9a-f-]{36}$/.test(vid)) {
    return new Response(null, { status: 400 });
  }
  const p = localDateParts(new Date());
  const day = `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  const sql = getSql();
  await sql`
    insert into ais.tool_opens (slug, opened_on, visitor_key)
    select ${slug}, ${day}::date, ${sha256(`${vid}:${day}`)}
    where exists (select 1 from ais.topics where slug = ${slug} and status = 'published')
    on conflict do nothing`;
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
