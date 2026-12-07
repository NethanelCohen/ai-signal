import type postgres from "postgres";
import {
  evaluationSchema,
  scoringMethodSchema,
  sourceSchema,
  taskSchema,
  topicContentSchema,
  type TopicContent,
} from "@/lib/content-schema";
import type { LinkCheck } from "./http";
import { sha256 } from "./normalize";
import type { Logger } from "./deps";

type Sql = postgres.Sql<Record<string, unknown>>;

export type ContentBundle = {
  sources: unknown[];
  tasks: unknown[];
  scoring: unknown[];
  topics: unknown[];
  evaluations: unknown[];
};

export type SyncStats = {
  topicsPublished: number;
  topicsHeld: number;
  topicsUnchanged: number;
  evaluationsPublished: number;
  evaluationsHeld: number;
  invalid: number;
};

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v);
}

export const contentHash = (v: unknown) => sha256(stableStringify(v));

async function checkAll(urls: string[], linkCheck: (u: string) => Promise<LinkCheck>, cache: Map<string, LinkCheck>) {
  const failures: { url: string; check: LinkCheck }[] = [];
  const unique = [...new Set(urls)];
  const queue = [...unique];
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift()!;
      let r = cache.get(u);
      if (!r) {
        r = await linkCheck(u);
        cache.set(u, r);
      }
      if (!r.ok) failures.push({ url: u, check: r });
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, unique.length) }, worker));
  return failures;
}

export function topicUrls(t: TopicContent): string[] {
  return [
    t.homepage,
    ...t.sources.map((s) => s.url),
    ...t.examples.map((e) => e.url),
    ...t.claims.map((c) => c.evidence_url),
    ...(t.pricing.source_url ? [t.pricing.source_url] : []),
    ...(t.availability.source_url ? [t.availability.source_url] : []),
    ...(t.free_tier.source_url ? [t.free_tier.source_url] : []),
    t.cta.url,
    t.quickstart.example.url,
    ...(t.data_notice?.policy_url ? [t.data_notice.policy_url] : []),
  ];
}

/** Content rules beyond the schema. */
export function topicRuleIssues(t: TopicContent, now: Date): string[] {
  const issues: string[] = [];
  const sourceUrls = new Set(t.sources.map((s) => s.url));
  for (const c of t.claims) {
    if (!sourceUrls.has(c.evidence_url)) issues.push(`claim evidence not listed in sources: ${c.evidence_url}`);
  }
  for (const f of [t.pricing, t.availability, t.free_tier]) {
    if (f.checked_at && new Date(`${f.checked_at}T00:00:00Z`) > now) issues.push("checked_at is in the future");
  }
  for (const s of t.sources) {
    if (new Date(`${s.accessed}T00:00:00Z`) > now) issues.push(`source accessed date in the future: ${s.url}`);
  }
  return issues;
}

/**
 * Sync repository content (sources, tasks, scoring, topics, evaluations) into the database.
 * A new topic version is published only after validation; otherwise it is held and the last
 * published version stays live.
 */
export async function syncContent(
  sql: Sql,
  bundle: ContentBundle,
  linkCheck: (u: string) => Promise<LinkCheck>,
  now: Date,
  log: Logger,
): Promise<SyncStats> {
  const stats: SyncStats = { topicsPublished: 0, topicsHeld: 0, topicsUnchanged: 0, evaluationsPublished: 0, evaluationsHeld: 0, invalid: 0 };
  const cache = new Map<string, LinkCheck>();

  for (const raw of bundle.sources) {
    const p = sourceSchema.safeParse(raw);
    if (!p.success) {
      stats.invalid++;
      log("error", `invalid source config: ${p.error.issues[0]?.message}`);
      continue;
    }
    const s = p.data;
    await sql`
      insert into ais.sources (id, name, publisher, url, homepage, kind, category, allowed_domains, approved, status, default_topic_slug, max_items_per_run)
      values (${s.id}, ${s.name}, ${s.publisher}, ${s.url}, ${s.homepage}, ${s.kind}, ${s.category}, ${s.allowed_domains}, ${s.approved}, ${s.status}, ${s.default_topic_slug ?? null}, ${s.max_items_per_run})
      on conflict (id) do update set name = excluded.name, publisher = excluded.publisher, url = excluded.url,
        homepage = excluded.homepage, kind = excluded.kind, category = excluded.category,
        allowed_domains = excluded.allowed_domains, approved = excluded.approved,
        status = case when excluded.status = 'paused' then 'paused'
                      when ais.sources.status = 'paused' then 'active' else ais.sources.status end,
        default_topic_slug = excluded.default_topic_slug, max_items_per_run = excluded.max_items_per_run`;
  }

  for (const raw of bundle.tasks) {
    const t = taskSchema.parse(raw);
    await sql`insert into ais.tasks (id, name, category, description, icon, keywords, featured, picks, sort_order, plan)
      values (${t.id}, ${t.name}, ${t.category}, ${t.description}, ${t.icon}, ${t.keywords}, ${t.featured}, ${sql.json(t.picks)}, ${t.sort_order}, ${t.plan ? sql.json(t.plan) : null})
      on conflict (id) do update set name = excluded.name, category = excluded.category, description = excluded.description,
        icon = excluded.icon, keywords = excluded.keywords, featured = excluded.featured, picks = excluded.picks, sort_order = excluded.sort_order,
        plan = excluded.plan`;
  }

  const methods = bundle.scoring.map((m) => scoringMethodSchema.parse(m));
  if (methods.filter((m) => m.active).length !== 1) throw new Error("exactly one scoring method must be active");
  await sql.begin(async (tx) => {
    await tx`update ais.scoring_methods set active = false where active`;
    for (const m of methods) {
      await tx`insert into ais.scoring_methods (version, weights, description, active)
        values (${m.version}, ${tx.json(m.weights)}, ${m.description}, ${m.active})
        on conflict (version) do update set description = excluded.description, active = excluded.active`;
      // weights of an existing version are immutable: a change requires a new version
    }
  });

  for (const raw of bundle.topics) {
    const p = topicContentSchema.safeParse(raw);
    const slug = (raw as { slug?: string })?.slug ?? "?";
    if (!p.success) {
      stats.invalid++;
      log("error", `topic ${slug} failed schema: ${p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`, { ref: slug });
      continue;
    }
    const t = p.data;
    const hash = contentHash(t);
    const [topic] = await sql<{ id: string }[]>`
      insert into ais.topics (slug, type, category, tags, aliases, name, repo)
      values (${t.slug}, ${t.type}, ${t.category}, ${t.tags}, ${t.aliases}, ${t.name}, ${t.repo ?? null})
      on conflict (slug) do update set updated_at = ais.topics.updated_at
      returning id`;
    const existing = await sql<{ id: string; status: string }[]>`
      select id, status from ais.topic_versions where topic_id = ${topic.id} and content_hash = ${hash}`;
    if (existing.length && existing[0].status !== "held") {
      stats.topicsUnchanged++;
      continue;
    }
    const issues = topicRuleIssues(t, now);
    const linkFailures = await checkAll(topicUrls(t), linkCheck, cache);
    for (const f of linkFailures) issues.push(`link unavailable (${f.check.status ?? f.check.note}): ${f.url}`);

    await sql.begin(async (tx) => {
      let versionId: string;
      if (existing.length) {
        versionId = existing[0].id;
      } else {
        const [{ next }] = await tx<{ next: number }[]>`
          select coalesce(max(version), 0) + 1 as next from ais.topic_versions where topic_id = ${topic.id}`;
        const [v] = await tx<{ id: string }[]>`
          insert into ais.topic_versions (topic_id, version, content, content_hash, status, created_by)
          values (${topic.id}, ${next}, ${tx.json(t as unknown as postgres.JSONValue)}, ${hash}, 'pending', 'content-sync')
          returning id`;
        versionId = v.id;
      }
      const validation = { checked_at: now.toISOString(), issues, urls_checked: [...new Set(topicUrls(t))].length };
      if (issues.length) {
        await tx`update ais.topic_versions set status = 'held', hold_reason = ${issues.join("; ")}, validation = ${tx.json(validation)} where id = ${versionId}`;
        stats.topicsHeld++;
        log("warn", `topic ${t.slug} held: ${issues.join("; ")}`, { ref: t.slug });
        return;
      }
      await tx`update ais.topic_versions set status = 'superseded' where topic_id = ${topic.id} and status = 'published'`;
      await tx`update ais.topic_versions set status = 'published', hold_reason = null, published_at = ${now}, validation = ${tx.json(validation)} where id = ${versionId}`;
      await tx`update ais.topics set status = 'published', published_version_id = ${versionId}, type = ${t.type},
        category = ${t.category}, tags = ${t.tags}, aliases = ${t.aliases}, name = ${t.name}, repo = ${t.repo ?? null}, updated_at = ${now}
        where id = ${topic.id}`;
      await tx`delete from ais.claims where subject_type = 'topic_version' and subject_id = ${versionId}`;
      for (const c of t.claims) {
        await tx`insert into ais.claims (subject_type, subject_id, text, evidence_url, evidence_quote, verified, checked_at)
          values ('topic_version', ${versionId}, ${c.text}, ${c.evidence_url}, ${c.evidence_quote}, true, ${now})`;
      }
      stats.topicsPublished++;
      log("info", `topic ${t.slug} published`, { ref: t.slug });
    });
  }

  for (const raw of bundle.evaluations) {
    const p = evaluationSchema.safeParse(raw);
    if (!p.success) {
      stats.invalid++;
      log("error", `invalid evaluation: ${p.error.issues[0]?.message}`);
      continue;
    }
    const e = p.data;
    const hash = contentHash(e);
    const dup = await sql<{ status: string }[]>`select status from ais.evaluations where content_hash = ${hash}`;
    if (dup.length && dup[0].status === "published") continue;
    const [topic] = await sql<{ id: string; status: string }[]>`select id, status from ais.topics where slug = ${e.topic}`;
    const issues: string[] = [];
    if (!topic || topic.status !== "published") issues.push(`topic ${e.topic} is not published`);
    const task = await sql`select 1 from ais.tasks where id = ${e.task}`;
    if (!task.length) issues.push(`unknown task ${e.task}`);
    const method = await sql`select 1 from ais.scoring_methods where version = ${e.method_version}`;
    if (!method.length) issues.push(`unknown method ${e.method_version}`);
    if (new Date(`${e.evaluated_at}T00:00:00Z`) > now) issues.push("evaluated_at in the future");
    const fails = await checkAll(e.evidence.map((x) => x.url), linkCheck, cache);
    for (const f of fails) issues.push(`evidence unavailable: ${f.url}`);
    if (!topic || !task.length || !method.length) {
      log("error", `evaluation ${e.topic}/${e.task} skipped: ${issues.join("; ")}`);
      stats.invalid++;
      continue;
    }
    const status = issues.length ? "held" : "published";
    await sql`insert into ais.evaluations (topic_id, task_id, scores, rationale, evidence, evaluated_at, method_version, status, hold_reason, content_hash)
      values (${topic.id}, ${e.task}, ${sql.json(e.scores)}, ${e.rationale}, ${sql.json(e.evidence)}, ${e.evaluated_at}, ${e.method_version}, ${status}, ${issues.length ? issues.join("; ") : null}, ${hash})
      on conflict (content_hash) do update set status = excluded.status, hold_reason = excluded.hold_reason`;
    if (status === "published") stats.evaluationsPublished++;
    else {
      stats.evaluationsHeld++;
      log("warn", `evaluation ${e.topic}/${e.task} held: ${issues.join("; ")}`);
    }
  }
  return stats;
}
