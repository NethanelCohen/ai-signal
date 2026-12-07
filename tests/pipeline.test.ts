import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NOW, closeSql, deps, fakeFetch, resetDb, rss } from "./helpers";
import { runPipeline } from "@/pipeline/run";
import type { ContentBundle } from "@/pipeline/content-sync";
import type { Enricher } from "@/pipeline/enrich";
import { getArchiveWeeks, getDirectory, getOpenCounts, getRankings, getTopic, getWeekUpdates } from "@/lib/queries";
import { pickTopTools, searchTools } from "@/lib/tools";
import { POST as openBeacon } from "@/app/api/open/route";
import { readOnly } from "@/lib/db";
import { currentWeekStart } from "@/lib/week";
import { contentBundle } from "../content";

type Sql = Awaited<ReturnType<typeof resetDb>>;
let sql: Sql;

const FEED_A = "https://feeds.test/official-a.xml";
const FEED_B = "https://feeds.test/official-b.xml";

const testSources = [
  { id: "test-official-a", name: "Official A", publisher: "Vendor A", url: FEED_A, homepage: "https://vendor-a.example.com/news", kind: "rss", category: "models", allowed_domains: ["vendor-a.example.com"] },
  { id: "test-official-b", name: "Official B", publisher: "Vendor B", url: FEED_B, homepage: "https://vendor-b.example.com/news", kind: "rss", category: "dev-tools", allowed_domains: ["vendor-b.example.com"] },
];

function bundle(over: Partial<ContentBundle> = {}): ContentBundle {
  return { ...contentBundle, sources: testSources, ...over };
}

const thisWeekItem = { title: "Vendor A ships Codex integration", link: "https://vendor-a.example.com/news/codex", date: "Sun, 06 Dec 2026 09:00:00 GMT", description: "<p>The new integration is available today.</p>" };
const lastWeekItem = { title: "Vendor A model update", link: "https://vendor-a.example.com/news/model", date: "Fri, 04 Dec 2026 12:00:00 GMT", description: "Older news." };

async function count(table: string) {
  const [r] = await sql.unsafe(`select count(*)::int as n from ais.${table}`);
  return r.n as number;
}

beforeEach(async () => {
  sql = await resetDb();
});
afterAll(async () => {
  await closeSql();
});

describe("acceptance: ingest → validate → auto-publish → week → archive", () => {
  it("publishes an official item, shows it in its week and keeps it in the archive", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem, lastWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    const r = await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    expect(r.status).toBe("success");
    expect(r.published).toBe(2);
    expect(r.content?.topicsPublished).toBe(12);

    const week = currentWeekStart(NOW);
    expect(week).toBe("2026-12-06");
    const thisWeek = await getWeekUpdates(week);
    expect(thisWeek.map((u) => u.title_original)).toEqual([thisWeekItem.title]);
    expect(thisWeek[0].topic_slug).toBe("codex-cli"); // matched by alias
    expect(thisWeek[0].ingested_at.toISOString()).toBe(NOW.toISOString()); // discovery time kept separately

    const weeks = await getArchiveWeeks();
    expect(weeks).toEqual([
      { week_start: "2026-12-06", count: 1 },
      { week_start: "2026-11-29", count: 1 },
    ]);
    const topic = await getTopic("codex-cli");
    expect(topic?.updates).toHaveLength(1);
  });

  it("week rollover: next week the item is no longer 'this week' but remains in the archive", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const nextSunday = new Date("2026-12-12T22:00:00Z"); // Sun 13 Dec 00:00 Asia/Jerusalem
    expect(currentWeekStart(nextSunday)).toBe("2026-12-13");
    expect(await getWeekUpdates(currentWeekStart(nextSunday))).toHaveLength(0);
    expect((await getWeekUpdates("2026-12-06")).length).toBe(1);
    expect((await getArchiveWeeks())[0].week_start).toBe("2026-12-06");
  });
});

describe("idempotency", () => {
  it("re-running does not duplicate content", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem, lastWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const before = { updates: await count("updates"), versions: await count("topic_versions"), evals: await count("evaluations"), claims: await count("claims") };
    const again = await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    expect(again.published).toBe(0);
    expect(again.content?.topicsUnchanged).toBe(12);
    expect({ updates: await count("updates"), versions: await count("topic_versions"), evals: await count("evaluations"), claims: await count("claims") }).toEqual(before);
  });

  it("overlapping runs do not duplicate (one is skipped by the lock)", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem, lastWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    const [a, b] = await Promise.all([
      runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() }),
      runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() }),
    ]);
    expect([a.status, b.status].sort()).toEqual(["skipped", "success"]);
    expect(await count("updates")).toBe(2);
  });

  it("same story with tracking params / trailing slash is de-duplicated", async () => {
    const dup = { ...thisWeekItem, link: "https://vendor-a.example.com/news/codex/?utm_source=rss" };
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem, dup]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    expect(await count("updates")).toBe(1);
  });
});

describe("failure isolation", () => {
  it("a failing source does not stop other sources or harm published content", async () => {
    const okFetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([lastWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch: okFetch }), { trigger: "test", content: bundle() });

    const fetch = fakeFetch({
      [FEED_A]: { status: 503 },
      [FEED_B]: { status: 200, body: rss([{ title: "Vendor B adds MCP support", link: "https://vendor-b.example.com/news/mcp", date: "Mon, 07 Dec 2026 08:00:00 GMT" }]) },
    });
    const r = await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    expect(r.status).toBe("partial");
    expect(r.sources.find((s) => s.sourceId === "test-official-a")?.ok).toBe(false);
    expect(fetch.calls.filter((c) => c === FEED_A)).toHaveLength(3); // bounded retries for a transient error
    expect(r.published).toBe(1);
    const all = await readOnly((tx) => tx`select title_original from ais.updates order by published_at`);
    expect(all.map((x) => x.title_original)).toEqual([lastWeekItem.title, "Vendor B adds MCP support"]);
    const [src] = await sql`select consecutive_failures, last_error from ais.sources where id = 'test-official-a'`;
    expect(src.consecutive_failures).toBe(1);
    expect(src.last_error).toContain("503");
    const [run] = await sql`select status from ais.runs where id = ${r.runId}`;
    expect(run.status).toBe("partial");
  });

  it("malformed feed is isolated to its source", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: "<html>not a feed</html>" }, [FEED_B]: { status: 200, body: rss([{ ...thisWeekItem, link: "https://vendor-b.example.com/x" }]) } });
    const r = await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    expect(r.status).toBe("partial");
    expect(r.published).toBe(1);
  });
});

describe("hold rules: partial source / unavailable link", () => {
  it("items without date or with a dead link stay pending with a documented reason; the run completes", async () => {
    const fetch = fakeFetch({
      [FEED_A]: {
        status: 200,
        body: rss([
          thisWeekItem,
          { title: "No date in feed", link: "https://vendor-a.example.com/news/nodate" },
          { title: "Dead link", link: "https://vendor-a.example.com/news/gone", date: "Sun, 06 Dec 2026 10:00:00 GMT" },
          { title: "Foreign link", link: "https://elsewhere.example.org/story", date: "Sun, 06 Dec 2026 10:00:00 GMT" },
        ]),
      },
      [FEED_B]: { status: 200, body: rss([]) },
    });
    const links = { "https://vendor-a.example.com/news/gone": { ok: false, status: 404, retryable: true, note: "not found" } };
    const r = await runPipeline(sql, deps({ fetch, links }), { trigger: "test", content: bundle() });
    expect(r.status).toBe("success");
    expect(r.published).toBe(1);
    const rows = await sql`select title_original, status, hold_reason, next_attempt_at from ais.updates order by title_original`;
    const by = Object.fromEntries(rows.map((x) => [x.title_original, x]));
    expect(by["No date in feed"].status).toBe("held");
    expect(by["No date in feed"].hold_reason).toContain("bad_date");
    expect(by["Dead link"].status).toBe("held");
    expect(by["Dead link"].hold_reason).toContain("link_unavailable");
    expect(by["Dead link"].next_attempt_at).not.toBeNull();
    expect(by["Foreign link"].status).toBe("rejected");
    expect(by["Foreign link"].hold_reason).toContain("foreign_domain");
    // public role sees only the published item
    const visible = await readOnly((tx) => tx`select title_original from ais.updates`);
    expect(visible.map((x) => x.title_original)).toEqual([thisWeekItem.title]);
  });

  it("a held item is retried later and published once the link recovers", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([{ ...thisWeekItem }]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch, links: { [thisWeekItem.link]: { ok: false, status: 502, retryable: true } } }), { trigger: "test", content: bundle() });
    let [row] = await sql`select status from ais.updates`;
    expect(row.status).toBe("held");
    const later = new Date(NOW.getTime() + 7 * 3600_000);
    await runPipeline(sql, deps({ fetch, now: () => later }), { trigger: "test", content: bundle() });
    [row] = await sql`select status, attempts from ais.updates`;
    expect(row.status).toBe("published");
    expect(row.attempts).toBe(2);
  });

  it("a topic update with an unavailable example is held and the last published version stays live", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const original = await getTopic("ollama");
    expect(original?.version).toBe(1);

    const topics = contentBundle.topics.map((t) =>
      (t as { slug: string }).slug === "ollama"
        ? { ...(t as object), goal: "גרסה חדשה שעדיין לא אומתה — מטרה מעודכנת לבדיקה.", examples: [{ title: "demo", url: "https://ollama.example.com/missing-demo", kind: "demo", basis: "docs" }] }
        : t,
    );
    const r = await runPipeline(sql, deps({ fetch, links: { "https://ollama.example.com/missing-demo": { ok: false, status: 404, retryable: true } } }), {
      trigger: "test",
      content: bundle({ topics }),
    });
    expect(r.content?.topicsHeld).toBe(1);
    const live = await getTopic("ollama");
    expect(live?.version).toBe(1);
    expect(live?.content.goal).toBe(original?.content.goal);
    const [held] = await sql`select status, hold_reason from ais.topic_versions where status = 'held'`;
    expect(held.hold_reason).toContain("missing-demo");
  });
});

describe("live ranking", () => {
  it("order and trend update after a new evaluation is published", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const before = await getRankings();
    const coding = before.tasks.find((t) => t.id === "agentic-coding")!;
    expect(coding.tools[0].slug).toBe("claude-code");
    expect(coding.tools.every((t) => t.trend === null)).toBe(true); // no history yet
    const connect = before.tasks.find((t) => t.id === "connect-tools")!;
    expect(connect.tools.every((t) => !t.rated)).toBe(true); // "not yet rated"

    const newEval = {
      topic: "codex-cli",
      task: "agentic-coding",
      evaluated_at: "2026-12-07",
      method_version: "v1",
      scores: { usefulness: 95, quality: 92, ease: 90, value: 85, maturity: 85 },
      rationale: "בדיקת מבחן: הערכה חדשה עם ראיות נוספות שמעלה את הציון.",
      evidence: [{ title: "openai/codex README", url: "https://github.com/openai/codex" }],
    };
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle({ evaluations: [...contentBundle.evaluations, newEval] }) });
    const after = await getRankings();
    expect(after.version).not.toBe(before.version); // open pages poll this and refresh
    const coding2 = after.tasks.find((t) => t.id === "agentic-coding")!;
    expect(coding2.tools[0].slug).toBe("codex-cli");
    expect(coding2.tools[0].trend?.direction).toBe("up");
    expect(coding2.tools[0].evaluated_at).toBe("2026-12-07");
  });
});

describe("dashboard: directory, search, top tools and open measurement", () => {
  const beacon = (slug: string, vid: string) => openBeacon(new Request("http://x/api/open", { method: "POST", body: JSON.stringify({ slug, vid }) }));
  const vid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  it("search by task or tool name returns up to 3 actionable tools", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const { tools, tasks } = await getDirectory();
    expect(tools.length).toBe(12);
    for (const t of tools) {
      expect(t.goal.length).toBeGreaterThan(10);
      expect(t.start_line.length).toBeGreaterThan(3);
    }
    const byTask = searchTools("לסכם PDF", tools, tasks);
    expect(byTask.length).toBe(3);
    expect(byTask.every((h) => h.task?.id === "summarize-pdf")).toBe(true);
    expect(searchTools("ollama", tools, tasks)[0].tool.slug).toBe("ollama");
    expect(searchTools("קלוד", tools, tasks).length).toBeLessThanOrEqual(3);
  });

  it("top 5 uses the rating until there is enough real usage, then opens (deduplicated)", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle() });
    const { tools } = await getDirectory();
    expect(pickTopTools(tools, await getOpenCounts()).basis).toBe("rated");

    // repeated clicks / refreshes from the same browser on the same day count once
    for (let i = 0; i < 5; i++) expect((await beacon("ollama", vid(1))).status).toBe(204);
    expect((await getOpenCounts()).ollama).toBe(1);
    // invalid input and unpublished slugs are ignored
    expect((await beacon("../etc", vid(1))).status).toBe(400);
    await beacon("no-such-tool", vid(2));
    expect((await getOpenCounts())["no-such-tool"]).toBeUndefined();

    // a little usage: still below the threshold -> heading stays "recommended"
    for (let i = 2; i < 12; i++) await beacon("ollama", vid(i));
    expect(pickTopTools(tools, await getOpenCounts()).basis).toBe("rated");

    // enough usage across enough tools -> ranked by opens
    const slugs = ["ollama", "mcp", "chatgpt", "claude-app", "codex-cli"];
    let n = 100;
    for (const [k, s] of slugs.entries()) for (let i = 0; i < 12 - k; i++) await beacon(s, vid(n++));
    const top = pickTopTools(tools, await getOpenCounts());
    expect(top.basis).toBe("opens");
    expect(top.tools[0].slug).toBe("ollama");
    expect(top.tools.length).toBe(5);

    // only aggregates are public; no raw rows, no visitor keys
    await expect(readOnly((tx) => tx`select * from ais.tool_opens`)).rejects.toThrow();
    const [row] = await sql`select visitor_key from ais.tool_opens limit 1`;
    expect(row.visitor_key).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("enrichment", () => {
  const good: Enricher = {
    enrich: async () => ({
      ok: true,
      usage: { input: 100, output: 50 },
      data: { title_he: "Vendor A משיקה אינטגרציה ל־Codex", summary_he: "האינטגרציה החדשה זמינה מהיום.", claims: [{ text_he: "זמינה מהיום", source_quote: "available today" }] },
    }),
  };
  const hallucinating: Enricher = {
    enrich: async () => ({ ok: true, usage: { input: 100, output: 50 }, data: { title_he: "כותרת", summary_he: "חינם לכולם לתמיד.", claims: [{ text_he: "חינם", source_quote: "free forever for everyone" }] } }),
  };

  it("applies a Hebrew summary only when every claim is backed by a source quote", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    const r = await runPipeline(sql, deps({ fetch, enricher: good }), { trigger: "test", content: bundle() });
    expect(r.enriched).toBe(1);
    const [u] = await getWeekUpdates("2026-12-06");
    expect(u.title_he).toContain("Codex");
    const [usage] = await sql`select requests, input_tokens from ais.api_usage`;
    expect(usage.requests).toBe(1);
  });

  it("rejects unsupported claims and keeps the verified source text published", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    const r = await runPipeline(sql, deps({ fetch, enricher: hallucinating }), { trigger: "test", content: bundle() });
    expect(r.enrichFailed).toBe(1);
    const [u] = await getWeekUpdates("2026-12-06");
    expect(u.title_he).toBeNull();
    expect(u.title_original).toBe(thisWeekItem.title);
    const [row] = await sql`select enrichment_status, enrichment_error from ais.updates`;
    expect(row.enrichment_status).toBe("pending"); // retried on a later run, up to the limit
    expect(row.enrichment_error).toContain("unsupported claims");
  });

  it("respects the daily token budget", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem, lastWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    const r = await runPipeline(sql, deps({ fetch, enricher: good, limits: { dailyTokenBudget: 120, maxEnrichPerRun: 10, maxUpdateAttempts: 5, maxEnrichAttempts: 3, lockLeaseSeconds: 600 } }), {
      trigger: "test",
      content: bundle(),
    });
    expect(r.enriched).toBe(1); // second call would exceed the budget
  });
});

describe("access control", () => {
  it("the public role cannot write or read operational tables", async () => {
    await expect(readOnly((tx) => tx`insert into ais.tasks (id, name, category, description) values ('x','x','x','x')`)).rejects.toThrow();
    await expect(readOnly((tx) => tx`select * from ais.runs`)).rejects.toThrow(/permission denied/);
    await expect(readOnly((tx) => tx`select hold_reason from ais.updates`)).rejects.toThrow(/permission denied/);
  });

  it("test-marked items are never visible publicly", async () => {
    const fetch = fakeFetch({ [FEED_A]: { status: 200, body: rss([thisWeekItem]) }, [FEED_B]: { status: 200, body: rss([]) } });
    await runPipeline(sql, deps({ fetch }), { trigger: "test", content: bundle(), isTest: true });
    expect(await count("updates")).toBe(1);
    expect(await getWeekUpdates("2026-12-06")).toHaveLength(0);
  });
});
