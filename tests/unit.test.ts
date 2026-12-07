import { matchTasks } from "@/lib/task-match";
import { actionLabel, addHistory, parseHistory, type HistoryItem } from "@/lib/history";
import { primaryAction } from "@/lib/tools";
import { checkLink } from "@/pipeline/http";
import { describe, expect, it } from "vitest";
import { weekStartOf, nextWeekStart, isValidWeekStart, formatWeekLabel } from "@/lib/week";
import { canonicalUrl, isAllowedHost, toPlainText } from "@/pipeline/normalize";
import { parseFeed } from "@/pipeline/feeds";
import { rank, totalScore, trend } from "@/lib/scoring";
import { validateUpdateFields } from "@/pipeline/validate";
import { verifyEnrichment } from "@/pipeline/enrich";
import { buildMatchers, matchTopic } from "@/pipeline/run";
import { taskSchema, topicContentSchema } from "@/lib/content-schema";
import { contentBundle } from "../content";

describe("week (Sunday 00:00 Asia/Jerusalem)", () => {
  it("winter (UTC+2) boundary", () => {
    expect(weekStartOf(new Date("2026-12-05T21:59:59Z"))).toBe("2026-11-29"); // Sat 23:59:59 IST
    expect(weekStartOf(new Date("2026-12-05T22:00:00Z"))).toBe("2026-12-06"); // Sun 00:00 IST
    expect(weekStartOf(new Date("2026-12-12T21:59:59Z"))).toBe("2026-12-06");
  });
  it("summer (UTC+3) boundary", () => {
    expect(weekStartOf(new Date("2026-07-04T20:59:59Z"))).toBe("2026-06-28");
    expect(weekStartOf(new Date("2026-07-04T21:00:00Z"))).toBe("2026-07-05");
  });
  it("helpers", () => {
    expect(nextWeekStart("2026-12-27")).toBe("2027-01-03");
    expect(isValidWeekStart("2026-12-06")).toBe(true);
    expect(isValidWeekStart("2026-12-07")).toBe(false);
    expect(isValidWeekStart("2026-02-30")).toBe(false);
    expect(formatWeekLabel("2026-12-06")).toContain("2026");
  });
});

describe("normalize", () => {
  it("canonical url strips tracking, fragments, www, trailing slash", () => {
    expect(canonicalUrl("http://www.Example.com/a/b/?utm_source=x&b=2&a=1#top")).toBe("https://example.com/a/b?a=1&b=2");
    expect(canonicalUrl("https://example.com/post/")).toBe("https://example.com/post");
  });
  it("allowed hosts include subdomains only", () => {
    expect(isAllowedHost("https://blog.openai.com/x", ["openai.com"])).toBe(true);
    expect(isAllowedHost("https://openai.com.evil.io/x", ["openai.com"])).toBe(false);
  });
  it("plain text removes markup and scripts", () => {
    expect(toPlainText('<p>Hello <b>world</b></p><script>alert(1)</script>&amp; more')).toBe("Hello world\n& more");
  });
});

describe("feeds", () => {
  it("parses RSS", () => {
    const items = parseFeed(`<rss version="2.0"><channel><item><title>A &amp; B</title><link>https://x.com/a</link><pubDate>Sat, 05 Dec 2026 09:00:00 GMT</pubDate><description><![CDATA[<p>Hi</p>]]></description></item></channel></rss>`);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("A & B");
    expect(items[0].publishedAt?.toISOString()).toBe("2026-12-05T09:00:00.000Z");
    expect(items[0].summary).toBe("Hi");
  });
  it("parses Atom", () => {
    const items = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>tag:1</id><title>v1.2</title><link rel="alternate" href="https://github.com/o/r/releases/tag/v1.2"/><updated>2026-12-06T10:00:00Z</updated><content type="html">notes</content></entry></feed>`);
    expect(items[0].url).toBe("https://github.com/o/r/releases/tag/v1.2");
    expect(items[0].externalId).toBe("tag:1");
  });
  it("rejects non-feeds", () => {
    expect(() => parseFeed("<html><body>nope</body></html>")).toThrow();
  });
});

describe("scoring", () => {
  const w = { usefulness: 0.35, quality: 0.25, ease: 0.15, value: 0.15, maturity: 0.1 };
  it("weighted total", () => {
    expect(totalScore({ usefulness: 100, quality: 100, ease: 100, value: 100, maturity: 100 }, w)).toBe(100);
    expect(totalScore({ usefulness: 80, quality: 60, ease: 40, value: 20, maturity: 0 }, w)).toBe(52);
  });
  it("trend only with history", () => {
    expect(trend(80, null)).toBeNull();
    expect(trend(82, 80)).toEqual({ direction: "up", delta: 2 });
  });
  it("unrated tools are listed last without rank", () => {
    const s = { usefulness: 50, quality: 50, ease: 50, value: 50, maturity: 50 };
    const rows = rank([{ topicId: "a", current: null, previous: null }, { topicId: "b", current: s, previous: null }], w);
    expect(rows.map((r) => [r.topicId, r.rank])).toEqual([["b", 1], ["a", null]]);
  });
});

describe("validation", () => {
  const source = { approved: true, status: "active", allowed_domains: ["openai.com"] };
  const now = new Date("2026-12-07T10:00:00Z");
  it("accepts a valid official item", () => {
    expect(validateUpdateFields({ title: "Hello", url: "https://openai.com/index/x", publishedAt: new Date("2026-12-06T10:00:00Z"), source }, now)).toEqual([]);
  });
  it("rejects foreign domains, future dates and unapproved sources", () => {
    const codes = (c: Parameters<typeof validateUpdateFields>[0]) => validateUpdateFields(c, now).map((i) => i.code);
    expect(codes({ title: "Hello", url: "https://evil.io/x", publishedAt: now, source })).toContain("foreign_domain");
    expect(codes({ title: "Hello", url: "https://openai.com/x", publishedAt: new Date("2026-12-20T00:00:00Z"), source })).toContain("future_date");
    expect(codes({ title: "Hello", url: "https://openai.com/x", publishedAt: now, source: { ...source, approved: false } })).toContain("source_not_approved");
  });
  it("enrichment claims must quote the source", () => {
    const src = { title: "Codex adds “cloud tasks”", summary: "Now available to Plus users." };
    expect(verifyEnrichment({ title_he: "x", summary_he: "yyyyyyyyyy", claims: [{ text_he: "a", source_quote: 'Codex adds "cloud tasks"' }] }, src).ok).toBe(true);
    expect(verifyEnrichment({ title_he: "x", summary_he: "yyyyyyyyyy", claims: [{ text_he: "a", source_quote: "free for everyone" }] }, src).ok).toBe(false);
  });
});

describe("topic matching", () => {
  const m = buildMatchers([
    { id: "1", slug: "codex-cli", category: "coding", aliases: ["Codex CLI", "Codex"], name: "Codex" },
    { id: "2", slug: "mcp", category: "integration", aliases: ["MCP"], name: "MCP" },
  ]);
  it("matches whole words only", () => {
    expect(matchTopic("Sierra completes 3 months of work in 2 days with Codex", m)?.slug).toBe("codex-cli");
    expect(matchTopic("MCPX is unrelated", m)).toBeNull();
  });
});

describe("repository content", () => {
  it("every topic passes the schema and the four types are covered", () => {
    const parsed = contentBundle.topics.map((t) => topicContentSchema.parse(t));
    expect(parsed.length).toBeGreaterThanOrEqual(6);
    expect(new Set(parsed.map((t) => t.type))).toEqual(new Set(["tool", "capability", "agent", "workflow"]));
    for (const t of parsed) {
      expect(t.examples.length).toBeGreaterThan(0);
      for (const c of t.claims) expect(t.sources.map((s) => s.url)).toContain(c.evidence_url);
    }
  });
});

describe("task matching", () => {
  const tasks = contentBundle.tasks.map((t) => taskSchema.parse(t));
  const top = (q: string) => matchTasks(q, tasks)[0]?.task.id;
  it("maps common Hebrew needs to tasks", () => {
    expect(top("לסכם PDF")).toBe("summarize-pdf");
    expect(top("סיכום מסמך")).toBe("summarize-pdf");
    expect(top("פגישה")).toBe("meeting-to-tasks");
    expect(top("לכתוב בדיקות לקוד")).toBe("write-tests");
    expect(top("מודל מקומי")).toBe("local-llm");
  });
  it("returns nothing for empty or unrelated queries", () => {
    expect(matchTasks("", tasks)).toEqual([]);
    expect(matchTasks("zzzzqqq", tasks)).toEqual([]);
  });
});


describe("link check", () => {
  const fetchBy = (map: Record<string, number>) => async (_u: string, init?: RequestInit) =>
    new Response(null, { status: map[(init?.method as string) ?? "GET"] ?? 500 });
  it("confirms a HEAD 404 with GET", async () => {
    expect((await checkLink(fetchBy({ HEAD: 404, GET: 200 }), "https://x.test/a")).ok).toBe(true);
  });
  it("still holds when GET also fails", async () => {
    const r = await checkLink(fetchBy({ HEAD: 404, GET: 404 }), "https://x.test/a");
    expect(r.ok).toBe(false);
    expect(r.retryable).toBe(true);
  });
});

describe("local history", () => {
  const base = { slug: "ollama", tool: "Ollama", title: "מדריך התחלה מהירה", href: "/topics/ollama#quickstart" } as const;
  it("keeps one entry per tool, newest first, max 12", () => {
    let l: HistoryItem[] = [];
    l = addHistory(l, { ...base, kind: "guide", at: 1 });
    l = addHistory(l, { slug: "mcp", tool: "MCP", kind: "guide", title: "x", href: "/topics/mcp", at: 2 });
    l = addHistory(l, { ...base, kind: "step", title: "שלב 2 מתוך 4", href: "/topics/ollama#qs-step-2", at: 3 });
    expect(l.map((x) => x.slug)).toEqual(["ollama", "mcp"]);
    expect(l[0].kind).toBe("step");
    for (let i = 0; i < 20; i++) l = addHistory(l, { ...base, slug: `t${i}`, kind: "guide", href: `/topics/t${i}`, at: 10 + i });
    expect(l.length).toBe(12);
  });
  it("a page view right after a step does not erase the more specific context", () => {
    let l = addHistory([], { ...base, kind: "step", title: "שלב 3", href: "/topics/ollama#qs-step-3", at: 1000 });
    l = addHistory(l, { ...base, kind: "guide", at: 2000 });
    expect(l[0].href).toBe("/topics/ollama#qs-step-3");
    expect(actionLabel(l[0])).toBe("המשך");
    expect(actionLabel({ ...l[0], kind: "guide" })).toBe("פתח שוב");
  });
  it("ignores unsafe links and corrupted storage", () => {
    expect(addHistory([], { ...base, kind: "guide", href: "https://evil.example/", at: 1 })).toEqual([]);
    expect(parseHistory("not json")).toEqual([]);
    expect(parseHistory(JSON.stringify([{ ...base, kind: "guide", at: 1 }, { foo: 1 }]))).toHaveLength(1);
  });
});

describe("primary action labels", () => {
  it("matches what the button actually does", () => {
    expect(primaryAction({ slug: "a", cta: { kind: "open", label: "x", url: "https://a.test" }, prompt: null }).label).toBe("פתח את הכלי");
    expect(primaryAction({ slug: "a", cta: { kind: "copy", label: "x", url: "https://a.test" }, prompt: "p" }).label).toBe("העתק פרומפט");
    const setup = primaryAction({ slug: "a", cta: { kind: "setup", label: "x", url: "https://a.test" }, prompt: null });
    expect(setup).toEqual({ kind: "quickstart", label: "התחל בהגדרה", href: "/topics/a#quickstart" });
  });
});

import { PAGE_SIZE, boardOrder, filterBoard } from "@/lib/tools";
import type { ToolLite } from "@/lib/tools";

describe("dashboard board", () => {
  const mk = (slug: string, extra: Partial<ToolLite> = {}): ToolLite =>
    ({ slug, name: slug, type: "tool", category: "coding", goal: `does ${slug}`, start_line: "", free: "yes", cta: { kind: "open", label: "", url: "" }, prompt: null, aliases: [], tags: [], data_notice: null, best_score: null, latest_at: null, news_7d: 0, ...extra }) as ToolLite;
  const tools = [
    mk("old", { best_score: 90 }),
    mk("fresh", { latest_at: "2026-12-06T10:00:00Z", news_7d: 2, free: "no" }),
    mk("mid", { latest_at: "2026-11-01T10:00:00Z", category: "automation" }),
  ];
  it("orders newest activity first, then score", () => {
    expect(boardOrder(tools).map((t) => t.slug)).toEqual(["fresh", "mid", "old"]);
  });
  it("filters by new, free, category and text", () => {
    expect(filterBoard(tools, { filter: "new" }).map((t) => t.slug)).toEqual(["fresh"]);
    expect(filterBoard(tools, { filter: "free" }).map((t) => t.slug)).toEqual(["mid", "old"]);
    expect(filterBoard(tools, { category: "automation" }).map((t) => t.slug)).toEqual(["mid"]);
    expect(filterBoard(tools, { q: "does old" }).map((t) => t.slug)).toEqual(["old"]);
  });
  it("shows 10 at first", () => expect(PAGE_SIZE).toBe(10));
});
