import { vi } from "vitest";
import { closeSql, getSql } from "@/lib/db";
import { migrate } from "../scripts/migrate";
import type { PipelineDeps } from "@/pipeline/deps";
import type { LinkCheck } from "@/pipeline/http";
import type { Enricher } from "@/pipeline/enrich";

vi.mock("next/server", () => ({ connection: async () => {} }));

export const TEST_DB = process.env.TEST_DATABASE_URL;

/** Fresh, isolated schema for each test file. Refuses to run against anything but a *_test database. */
export async function resetDb() {
  if (!TEST_DB) throw new Error("TEST_DATABASE_URL is not set");
  if (!/_test(\?|$)/.test(TEST_DB)) throw new Error("TEST_DATABASE_URL must point to a database whose name ends with _test");
  process.env.DATABASE_URL = TEST_DB;
  await closeSql();
  const sql = getSql();
  await sql.unsafe("drop schema if exists ais cascade");
  await migrate(undefined, true);
  return sql;
}

export const NOW = new Date("2026-12-07T10:00:00Z"); // Monday; week starts Sunday 2026-12-06 (Asia/Jerusalem)

export type FakeRoute = { status: number; body?: string; headers?: Record<string, string> } | (() => { status: number; body?: string });

export function fakeFetch(routes: Record<string, FakeRoute>) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const r = routes[url];
    if (!r) throw new TypeError(`fetch failed: ${url}`);
    const v = typeof r === "function" ? r() : r;
    return new Response(v.body ?? "", { status: v.status, headers: (v as { headers?: Record<string, string> }).headers });
  };
  return Object.assign(fn, { calls });
}

export function deps(over: Partial<PipelineDeps> & { links?: Record<string, LinkCheck>; enricher?: Enricher | null } = {}): PipelineDeps {
  const links = over.links ?? {};
  return {
    fetch: over.fetch ?? fakeFetch({}),
    now: over.now ?? (() => NOW),
    linkCheck: over.linkCheck ?? (async (u: string) => links[u] ?? { ok: true, status: 200, retryable: false }),
    enricher: over.enricher ?? null,
    limits: { maxEnrichPerRun: 10, dailyTokenBudget: 100_000, maxUpdateAttempts: 5, maxEnrichAttempts: 3, lockLeaseSeconds: 600, ...(over.limits ?? {}) },
    collectSignals: over.collectSignals ?? false,
  };
}

export function rss(items: { title: string; link?: string; date?: string; description?: string }[]) {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Test</title>${items
    .map(
      (i) =>
        `<item><title><![CDATA[${i.title}]]></title>${i.link ? `<link>${i.link}</link><guid>${i.link}</guid>` : ""}${
          i.date ? `<pubDate>${i.date}</pubDate>` : ""
        }<description><![CDATA[${i.description ?? ""}]]></description></item>`,
    )
    .join("")}</channel></rss>`;
}

export { closeSql };
