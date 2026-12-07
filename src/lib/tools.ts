/** Client-safe tool directory types and pure helpers (search, top-5). No DB access here. */
import { matchTasks, normalize } from "./task-match";

export type ToolCta = { kind: "open" | "setup" | "copy"; label: string; url: string };

export type ToolLite = {
  slug: string;
  name: string;
  type: string;
  category: string;
  goal: string; // one sentence: what it does
  start_line: string; // what is needed to start (account / install / payment)
  free: "yes" | "limited" | "no";
  cta: ToolCta;
  prompt: string | null;
  aliases: string[];
  tags: string[];
  data_notice: { sends: string; service: string } | null;
  best_score: number | null; // best editorial score across tasks
  latest_at: string | null; // ISO time of the newest published update about this tool
  news_7d: number; // published updates about it in the last 7 days
};

export type TaskLite = { id: string; name: string; description: string; keywords: string[]; featured: boolean; picks: { slug: string; why: string }[] };

export type SearchHit = { tool: ToolLite; reason: string; task: { id: string; name: string } | null };

/** One field for tool names and tasks. Tool-name hits first, then the ranked picks of matching tasks. */
export function searchTools(query: string, tools: ToolLite[], tasks: TaskLite[], limit = 3): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const scored: { hit: SearchHit; score: number }[] = [];
  for (const tool of tools) {
    const names = [tool.name, tool.slug.replace(/-/g, " "), ...tool.aliases].map(normalize);
    let score = 0;
    if (names.some((n) => n === q)) score = 100;
    else if (names.some((n) => n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q)))) score = 60;
    else if (q.length >= 3 && names.some((n) => n.includes(q))) score = 40;
    else if (q.length >= 3 && tool.tags.map(normalize).some((t) => t.includes(q))) score = 15;
    if (score) scored.push({ hit: { tool, reason: tool.goal, task: null }, score });
  }
  const bySlug = new Map(tools.map((t) => [t.slug, t]));
  for (const { task, score } of matchTasks(query, tasks)) {
    task.picks.forEach((p, i) => {
      const tool = bySlug.get(p.slug);
      if (tool) scored.push({ hit: { tool, reason: p.why, task: { id: task.id, name: task.name } }, score: 30 + score - i * 3 });
    });
  }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: SearchHit[] = [];
  for (const s of scored) {
    if (seen.has(s.hit.tool.slug)) continue;
    seen.add(s.hit.tool.slug);
    out.push(s.hit);
    if (out.length === limit) break;
  }
  return out;
}

/** Minimum real usage before the dashboard ranks by opens instead of the editorial score. */
export const OPENS_THRESHOLD = { total: 50, tools: 5 };

export type TopTools = { basis: "opens"; tools: (ToolLite & { opens: number })[] } | { basis: "rated"; tools: ToolLite[] };

export function pickTopTools(tools: ToolLite[], opens: Record<string, number>, n = 5): TopTools {
  const withOpens = tools.filter((t) => (opens[t.slug] ?? 0) > 0);
  const total = withOpens.reduce((s, t) => s + opens[t.slug], 0);
  if (total >= OPENS_THRESHOLD.total && withOpens.length >= Math.min(OPENS_THRESHOLD.tools, n)) {
    return {
      basis: "opens",
      tools: withOpens
        .map((t) => ({ ...t, opens: opens[t.slug] }))
        .sort((a, b) => b.opens - a.opens || (b.best_score ?? 0) - (a.best_score ?? 0))
        .slice(0, n),
    };
  }
  return {
    basis: "rated",
    tools: tools
      .filter((t) => t.best_score !== null)
      .sort((a, b) => (b.best_score ?? 0) - (a.best_score ?? 0) || a.name.localeCompare(b.name))
      .slice(0, n),
  };
}

/** Primary action: one per tool, label matches what happens. */
export function primaryAction(tool: Pick<ToolLite, "slug" | "cta" | "prompt">): { kind: "open" | "quickstart" | "copy"; label: string; href: string } {
  if (tool.cta.kind === "copy" && tool.prompt) return { kind: "copy", label: "העתק פרומפט", href: tool.cta.url };
  if (tool.cta.kind === "open") return { kind: "open", label: "פתח את הכלי", href: tool.cta.url };
  return { kind: "quickstart", label: "התחל בהגדרה", href: `/topics/${tool.slug}#quickstart` };
}

// ---- dashboard board: filter + order (pure, client-safe)
export type BoardFilter = "all" | "new" | "free";
export const PAGE_SIZE = 10;
/** Has published updates from the last 7 days (computed in the DB). */
export const isNew = (t: Pick<ToolLite, "news_7d">) => t.news_7d > 0;

/** Newest activity first, then editorial score, then name. */
export function boardOrder(tools: ToolLite[]): ToolLite[] {
  return [...tools].sort(
    (a, b) =>
      (b.latest_at ? Date.parse(b.latest_at) : 0) - (a.latest_at ? Date.parse(a.latest_at) : 0) ||
      (b.best_score ?? -1) - (a.best_score ?? -1) ||
      a.name.localeCompare(b.name),
  );
}

export function filterBoard(tools: ToolLite[], opts: { q?: string; filter?: BoardFilter; category?: string }): ToolLite[] {
  const n = normalize(opts.q ?? "");
  return boardOrder(tools).filter((t) => {
    if (opts.category && t.category !== opts.category) return false;
    if (opts.filter === "new" && !isNew(t)) return false;
    if (opts.filter === "free" && t.free === "no") return false;
    if (!n) return true;
    const hay = normalize([t.name, t.goal, ...t.aliases, ...t.tags].join(" "));
    return n.split(" ").every((w) => hay.includes(w));
  });
}
