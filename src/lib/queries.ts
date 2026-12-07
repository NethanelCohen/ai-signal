import { connection } from "next/server";
import { readOnly } from "./db";
import type { TopicContent, ScoreKey, TaskPick } from "./content-schema";
import { rank, totalScore, type Scores, type Weights } from "./scoring";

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

export async function getRankings(): Promise<{ method: { version: string; weights: Weights; description: string }; tasks: TaskRanking[]; version: string }> {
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
}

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

// ------------------------------------------------------------------ task-first discovery

export type TaskSummary = {
  id: string;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  featured: boolean;
  category: string;
  pick_names: string[];
};

export async function getTasks(): Promise<TaskSummary[]> {
  await connection();
  return readOnly(async (sql) => {
    const rows = await sql<(Omit<TaskSummary, "pick_names"> & { picks: TaskPick[] })[]>`
      select id, name, description, icon, keywords, featured, category, picks from ais.tasks order by sort_order, id`;
    const topics = await sql<{ slug: string; name: string }[]>`select slug, name from ais.topics`;
    const name = new Map(topics.map((t) => [t.slug, t.name]));
    return rows.map(({ picks, ...r }) => ({ ...r, pick_names: picks.map((p) => name.get(p.topic)).filter((x): x is string => Boolean(x)) }));
  });
}

export type Recommendation = {
  slug: string;
  name: string;
  type: TopicContent["type"];
  why: string;
  prompt: string | null;
  outcome: string;
  start_needs: string[];
  time_to_start: string;
  free_tier: TopicContent["free_tier"];
  pricing: TopicContent["pricing"];
  cta: TopicContent["cta"];
  example: TopicContent["quickstart"]["example"];
  data_notice: TopicContent["data_notice"] | null;
  score: number | null;
  rank: number | null;
  evaluated_at: string | null;
};

/** Recommendations for one task: picks ordered by published score (rated first), each with first-glance facts. */
export async function getTaskRecommendations(taskId: string) {
  await connection();
  const rankings = await getRankings();
  const ranking = rankings.tasks.find((t) => t.id === taskId);
  return readOnly(async (sql) => {
    const [task] = await sql<{ id: string; name: string; description: string; icon: string; picks: TaskPick[] }[]>`
      select id, name, description, icon, picks from ais.tasks where id = ${taskId}`;
    if (!task || !ranking) return null;
    const slugs = task.picks.map((p) => p.topic);
    const topics = await sql<{ slug: string; name: string; type: TopicContent["type"]; content: TopicContent }[]>`
      select t.slug, t.name, t.type, v.content from ais.topics t join ais.topic_versions v on v.id = t.published_version_id
      where t.slug = any(${slugs})`;
    const recs: Recommendation[] = [];
    for (const pick of task.picks) {
      const t = topics.find((x) => x.slug === pick.topic);
      if (!t) continue; // not published (yet)
      const r = ranking.tools.find((x) => x.slug === pick.topic);
      recs.push({
        slug: t.slug,
        name: t.name,
        type: t.type,
        why: pick.why,
        prompt: pick.prompt ?? t.content.quickstart.prompt ?? null,
        outcome: t.content.outcome,
        start_needs: t.content.start_needs,
        time_to_start: t.content.time_to_start,
        free_tier: t.content.free_tier,
        pricing: t.content.pricing,
        cta: t.content.cta,
        example: t.content.quickstart.example,
        data_notice: t.content.data_notice ?? null,
        score: r?.total ?? null,
        rank: r?.rank ?? null,
        evaluated_at: r?.evaluated_at ?? null,
      });
    }
    recs.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    return { task: { id: task.id, name: task.name, description: task.description, icon: task.icon }, recs, method: rankings.method.version };
  });
}
