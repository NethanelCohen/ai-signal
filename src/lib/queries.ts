import { cache } from "react";
import { connection } from "next/server";
import { readOnly } from "./db";
import type { TopicContent, ScoreKey, TaskPick } from "./content-schema";
import { rank, totalScore, type Scores, type Weights } from "./scoring";
import type { TaskLite, ToolLite } from "./tools";

export type UpdateRow = {
  id: string;
  canonical_url: string;
  title_original: string;
  summary_original: string | null;
  title_he: string | null;
  summary_he: string | null;
  published_at: Date;
  ingested_at: Date;
  week_start: string;
  category: string;
  enrichment_status: string;
  source_name: string;
  publisher: string;
  topic_slug: string | null;
  topic_name: string | null;
};

const updateCols = (sql: import("./db").TxSql) => sql`
  u.id, u.canonical_url, u.title_original, u.summary_original, u.title_he, u.summary_he,
  u.published_at, u.ingested_at, to_char(u.week_start, 'YYYY-MM-DD') as week_start, u.category, u.enrichment_status,
  s.name as source_name, s.publisher, t.slug as topic_slug, t.name as topic_name`;

export async function getSiteStatus() {
  await connection();
  return readOnly(async (sql) => {
    const [row] = await sql<{ last_source_check_at: Date | null; last_run_finished_at: Date | null; last_run_status: string | null }[]>`
      select * from ais.public_status`;
    return row;
  });
}

export async function getWeekUpdates(weekStart: string, category?: string) {
  await connection();
  return readOnly(
    (sql) => sql<UpdateRow[]>`
      select ${updateCols(sql)}
      from ais.updates u join ais.sources s on s.id = u.source_id left join ais.topics t on t.id = u.topic_id
      where u.week_start = ${weekStart} ${category ? sql`and u.category = ${category}` : sql``}
      order by u.published_at desc`,
  );
}

/** Recent news whose title or summary mentions one of the keywords (newest first). */
export async function getNewsFor(keywords: string[], limit = 3) {
  await connection();
  const pats = keywords.map((k) => `%${k.replace(/[%_\\]/g, "")}%`).filter((p) => p.length > 3);
  if (!pats.length) return [];
  return readOnly(
    (sql) => sql<UpdateRow[]>`
      select ${updateCols(sql)}
      from ais.updates u join ais.sources s on s.id = u.source_id left join ais.topics t on t.id = u.topic_id
      where u.title_original ilike any(${pats}) or u.summary_original ilike any(${pats})
      order by u.published_at desc limit ${limit}`,
  );
}

export type TopicCard = {
  slug: string;
  type: TopicContent["type"];
  category: string;
  tags: string[];
  name: string;
  goal: string;
  updated_at: Date;
};

export async function listTopics(filters: { q?: string; type?: string; category?: string; tag?: string } = {}) {
  await connection();
  const q = filters.q?.trim().slice(0, 100);
  return readOnly(
    (sql) => sql<TopicCard[]>`
      select t.slug, t.type, t.category, t.tags, t.name, v.content->>'goal' as goal, t.updated_at
      from ais.topics t join ais.topic_versions v on v.id = t.published_version_id
      where true
        ${filters.type ? sql`and t.type = ${filters.type}` : sql``}
        ${filters.category ? sql`and t.category = ${filters.category}` : sql``}
        ${filters.tag ? sql`and ${filters.tag} = any(t.tags)` : sql``}
        ${
          q
            ? sql`and (t.name ilike ${"%" + q + "%"} or t.slug ilike ${"%" + q + "%"}
                 or v.content->>'goal' ilike ${"%" + q + "%"} or v.content->>'example_task' ilike ${"%" + q + "%"}
                 or exists (select 1 from unnest(t.tags || t.aliases) x where x ilike ${"%" + q + "%"}))`
            : sql``
        }
      order by t.name`,
  );
}

export async function getFacets() {
  await connection();
  return readOnly(async (sql) => {
    const rows = await sql<{ type: string; category: string; tags: string[] }[]>`select type, category, tags from ais.topics`;
    return {
      types: [...new Set(rows.map((r) => r.type))].sort(),
      categories: [...new Set(rows.map((r) => r.category))].sort(),
      tags: [...new Set(rows.flatMap((r) => r.tags))].sort(),
    };
  });
}

export async function getTopic(slug: string) {
  await connection();
  return readOnly(async (sql) => {
    const [t] = await sql<{ id: string; slug: string; status: string; content: TopicContent; version: number; published_at: Date; updated_at: Date }[]>`
      select t.id, t.slug, t.status, v.content, v.version, v.published_at, t.updated_at
      from ais.topics t join ais.topic_versions v on v.id = t.published_version_id
      where t.slug = ${slug}`;
    if (!t) return null;
    const updates = await sql<UpdateRow[]>`
      select ${updateCols(sql)}
      from ais.updates u join ais.sources s on s.id = u.source_id left join ais.topics t on t.id = u.topic_id
      where u.topic_id = ${t.id} order by u.published_at desc limit 20`;
    const evaluations = await sql<{ task_id: string; task_name: string; evaluated_at: string }[]>`
      select distinct on (e.task_id) e.task_id, k.name as task_name, to_char(e.evaluated_at, 'YYYY-MM-DD') as evaluated_at
      from ais.evaluations e join ais.tasks k on k.id = e.task_id
      where e.topic_id = ${t.id} order by e.task_id, e.evaluated_at desc`;
    return { ...t, updates, evaluations };
  });
}

export type RankedTool = {
  slug: string;
  name: string;
  rank: number | null;
  total: number | null;
  trend: ReturnType<typeof rank>[number]["trend"];
  rated: boolean;
  scores: Scores | null;
  rationale: string | null;
  evidence: { title: string; url: string }[];
  evaluated_at: string | null;
  method_version: string | null;
};

export type TaskRanking = { id: string; name: string; category: string; description: string; tools: RankedTool[] };

export const getRankings = cache(async function getRankings(): Promise<{ method: { version: string; weights: Weights; description: string }; tasks: TaskRanking[]; version: string }> {
  await connection();
  return readOnly(async (sql) => {
    const [method] = await sql<{ version: string; weights: Weights; description: string }[]>`
      select version, weights, description from ais.scoring_methods where active`;
    const tasks = (
      await sql<{ id: string; name: string; category: string; description: string; picks: TaskPick[] }[]>`
        select id, name, category, description, picks from ais.tasks order by sort_order, id`
    ).map((t) => ({ ...t, candidates: t.picks.map((p) => p.topic) }));
    const evals = await sql<
      { task_id: string; topic_id: string; slug: string; name: string; scores: Scores; rationale: string; evidence: { title: string; url: string }[]; evaluated_at: string; method_version: string; rn: number }[]
    >`
      select * from (
        select e.task_id, e.topic_id, t.slug, t.name, e.scores, e.rationale, e.evidence,
          to_char(e.evaluated_at, 'YYYY-MM-DD') as evaluated_at, e.method_version,
          row_number() over (partition by e.task_id, e.topic_id order by e.evaluated_at desc, e.created_at desc) as rn
        from ais.evaluations e join ais.topics t on t.id = e.topic_id
      ) x where rn <= 2`;
    const topics = await sql<{ id: string; slug: string; name: string }[]>`select id, slug, name from ais.topics`;
    const [{ v }] = await sql<{ v: string | null }[]>`select max(created_at)::text as v from ais.evaluations`;

    const out: TaskRanking[] = tasks.map((task) => {
      const byTopic = new Map<string, { cur?: (typeof evals)[number]; prev?: (typeof evals)[number] }>();
      for (const e of evals.filter((x) => x.task_id === task.id)) {
        const entry = byTopic.get(e.topic_id) ?? {};
        if (Number(e.rn) === 1) entry.cur = e;
        else entry.prev = e;
        byTopic.set(e.topic_id, entry);
      }
      for (const slug of task.candidates) {
        const t = topics.find((x) => x.slug === slug);
        if (t && !byTopic.has(t.id)) byTopic.set(t.id, {});
      }
      const ranked = rank(
        [...byTopic.entries()].map(([topicId, e]) => ({ topicId, current: e.cur?.scores ?? null, previous: e.prev?.scores ?? null })),
        method.weights,
      );
      const tools: RankedTool[] = ranked.map((r) => {
        const e = byTopic.get(r.topicId)!;
        const t = topics.find((x) => x.id === r.topicId)!;
        return {
          slug: t.slug,
          name: t.name,
          rank: r.rank,
          total: r.total,
          trend: r.trend,
          rated: r.rated,
          scores: e.cur?.scores ?? null,
          rationale: e.cur?.rationale ?? null,
          evidence: e.cur?.evidence ?? [],
          evaluated_at: e.cur?.evaluated_at ?? null,
          method_version: e.cur?.method_version ?? null,
        };
      });
      return { id: task.id, name: task.name, category: task.category, description: task.description, tools };
    });
    return { method, tasks: out, version: v ?? "none" };
  });
});

export async function getRankingsVersion(): Promise<string> {
  await connection();
  return readOnly(async (sql) => {
    const [{ v }] = await sql<{ v: string | null }[]>`select max(created_at)::text as v from ais.evaluations`;
    return v ?? "none";
  });
}

export type AttentionSignal = { slug: string; name: string; latest: number; latest_on: string; previous: number; previous_on: string; delta: number; source_url: string };

/** Measurable attention: GitHub stars growth, only where an earlier measurement (≥6 days before) exists. */
export async function getAttentionSignals(): Promise<AttentionSignal[]> {
  await connection();
  return readOnly(
    (sql) => sql<AttentionSignal[]>`
      with latest as (
        select distinct on (topic_id) topic_id, value, measured_on, source_url from ais.signals
        where kind = 'github_stars' order by topic_id, measured_on desc
      ), prev as (
        select distinct on (s.topic_id) s.topic_id, s.value, s.measured_on from ais.signals s join latest l on l.topic_id = s.topic_id
        where s.kind = 'github_stars' and s.measured_on <= l.measured_on - 6 order by s.topic_id, s.measured_on desc
      )
      select t.slug, t.name, l.value::float8 as latest, to_char(l.measured_on, 'YYYY-MM-DD') as latest_on,
             p.value::float8 as previous, to_char(p.measured_on, 'YYYY-MM-DD') as previous_on,
             (l.value - p.value)::float8 as delta, l.source_url
      from latest l join prev p on p.topic_id = l.topic_id join ais.topics t on t.id = l.topic_id
      order by delta desc limit 5`,
  );
}

export async function getArchiveWeeks(category?: string) {
  await connection();
  return readOnly(
    (sql) => sql<{ week_start: string; count: number }[]>`
      select to_char(week_start, 'YYYY-MM-DD') as week_start, count(*)::int as count
      from ais.updates where true ${category ? sql`and category = ${category}` : sql``}
      group by week_start order by week_start desc`,
  );
}

export async function getUpdateCategories() {
  await connection();
  return readOnly(async (sql) => (await sql<{ category: string }[]>`select distinct category from ais.updates order by 1`).map((r) => r.category));
}

export { totalScore };
export type { ScoreKey };

// ------------------------------------------------------------------ dashboard / all tools


/** Everything the dashboard search and the tool list need, in one small payload. */
export const getDirectory = cache(async function getDirectory(): Promise<{ tools: ToolLite[]; tasks: TaskLite[] }> {
  await connection();
  const rankings = await getRankings();
  return readOnly(async (sql) => {
    const rows = await sql<{ slug: string; name: string; type: string; category: string; aliases: string[]; tags: string[]; content: TopicContent }[]>`
      select t.slug, t.name, t.type, t.category, t.aliases, t.tags, v.content
      from ais.topics t join ais.topic_versions v on v.id = t.published_version_id order by t.name`;
    const newsRows = await sql<{ slug: string; latest: Date; recent: number }[]>`
      select t.slug, max(u.published_at) as latest,
             count(*) filter (where u.published_at > now() - interval '7 days')::int as recent
      from ais.updates u join ais.topics t on t.id = u.topic_id
      group by t.slug`;
    const news = new Map(newsRows.map((n) => [n.slug, { latest: new Date(n.latest).toISOString(), recent: n.recent }]));
    const best = new Map<string, number>();
    for (const task of rankings.tasks)
      for (const r of task.tools) if (r.total !== null && r.total > (best.get(r.slug) ?? -1)) best.set(r.slug, r.total);
    const tools: ToolLite[] = rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      type: r.type,
      category: r.category,
      goal: r.content.goal,
      start_line: r.content.start_line ?? r.content.start_needs[0],
      free: r.content.free_tier.available,
      cta: r.content.cta,
      prompt: r.content.quickstart.prompt ?? null,
      aliases: r.aliases,
      tags: r.tags,
      data_notice: r.content.data_notice ? { sends: r.content.data_notice.sends, service: r.content.data_notice.service } : null,
      best_score: best.get(r.slug) ?? null,
      latest_at: news.get(r.slug)?.latest ?? null,
      news_7d: news.get(r.slug)?.recent ?? 0,
    }));
    const published = new Set(tools.map((t) => t.slug));
    const taskRows = await sql<{ id: string; name: string; description: string; keywords: string[]; featured: boolean; picks: TaskPick[] }[]>`
      select id, name, description, keywords, featured, picks from ais.tasks order by sort_order, id`;
    const tasks: TaskLite[] = taskRows.map((t) => {
      const ranked = rankings.tasks.find((x) => x.id === t.id)?.tools ?? [];
      const order = (slug: string) => ranked.find((x) => x.slug === slug)?.rank ?? 999;
      const picks = t.picks
        .filter((p) => published.has(p.topic))
        .map((p, i) => ({ slug: p.topic, why: p.why, i }))
        .sort((a, b) => order(a.slug) - order(b.slug) || a.i - b.i)
        .map(({ slug, why }) => ({ slug, why }));
      return { id: t.id, name: t.name, description: t.description, keywords: t.keywords, featured: t.featured, picks };
    });
    return { tools, tasks };
  });
});

/** Distinct-visitor opens per tool over the last 7 days (aggregates only). */
export async function getOpenCounts(): Promise<Record<string, number>> {
  await connection();
  return readOnly(async (sql) => {
    const rows = await sql<{ slug: string; opens: number }[]>`select slug, opens from ais.tool_open_counts_7d`;
    return Object.fromEntries(rows.map((r) => [r.slug, Number(r.opens)]));
  });
}
