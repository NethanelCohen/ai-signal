import type postgres from "postgres";
import { weekStartOf } from "@/lib/week";
import { parseFeed } from "./feeds";
import { fetchWithRetry, HttpError } from "./http";
import { canonicalUrl, sha256 } from "./normalize";
import { summarizeIssues, validateUpdateFields, type Issue } from "./validate";
import { verifyEnrichment } from "./enrich";
import { syncContent, type ContentBundle, type SyncStats } from "./content-sync";
import type { Logger, PipelineDeps } from "./deps";

type Sql = postgres.Sql<Record<string, unknown>>;

export type RunTrigger = "cron" | "manual" | "cli" | "test";

export type SourceResult = { sourceId: string; ok: boolean; fetched: number; inserted: number; error?: string; notModified?: boolean };

export type RunResult = {
  runId: string | null;
  status: "success" | "partial" | "failed" | "skipped";
  sources: SourceResult[];
  published: number;
  held: number;
  rejected: number;
  enriched: number;
  enrichFailed: number;
  content?: SyncStats;
  signals: number;
  errors: string[];
};

type SourceRow = {
  id: string;
  name: string;
  publisher: string;
  url: string;
  kind: string;
  category: string;
  allowed_domains: string[];
  approved: boolean;
  status: string;
  default_topic_slug: string | null;
  max_items_per_run: number;
  etag: string | null;
  last_modified: string | null;
};

type TopicMatcher = { id: string; slug: string; category: string; patterns: RegExp[] };

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildMatchers(topics: { id: string; slug: string; category: string; aliases: string[]; name: string }[]): TopicMatcher[] {
  return topics.map((t) => ({
    id: t.id,
    slug: t.slug,
    category: t.category,
    patterns: [...new Set([...t.aliases])]
      .sort((a, b) => b.length - a.length)
      .map((a) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(a)}($|[^\\p{L}\\p{N}])`, "iu")),
  }));
}

export function matchTopic(text: string, matchers: TopicMatcher[]): TopicMatcher | null {
  let best: { m: TopicMatcher; idx: number } | null = null;
  for (const m of matchers) {
    for (const re of m.patterns) {
      const hit = re.exec(text);
      if (hit && (best === null || hit.index < best.idx)) best = { m, idx: hit.index };
    }
  }
  return best?.m ?? null;
}

// ------------------------------------------------------------------ locking

async function acquireLock(sql: Sql, runId: string, leaseSeconds: number): Promise<boolean> {
  const rows = await sql`
    update ais.locks set holder = ${runId}, expires_at = now() + make_interval(secs => ${leaseSeconds})
    where name = 'daily-run' and (holder is null or expires_at < now())
    returning name`;
  return rows.length === 1;
}

async function releaseLock(sql: Sql, runId: string) {
  await sql`update ais.locks set holder = null, expires_at = 'epoch' where name = 'daily-run' and holder = ${runId}`;
}

// ------------------------------------------------------------------ main

export async function runPipeline(
  sql: Sql,
  deps: PipelineDeps,
  opts: { trigger: RunTrigger; content?: ContentBundle; sourceIds?: string[]; isTest?: boolean },
): Promise<RunResult> {
  const now = deps.now();
  const result: RunResult = {
    runId: null,
    status: "success",
    sources: [],
    published: 0,
    held: 0,
    rejected: 0,
    enriched: 0,
    enrichFailed: 0,
    signals: 0,
    errors: [],
  };

  const [run] = await sql<{ id: string }[]>`insert into ais.runs (trigger, started_at) values (${opts.trigger}, ${now}) returning id`;
  result.runId = run.id;
  const events: { level: string; message: string; source_id: string | null; ref: string | null }[] = [];
  const log: Logger = (level, message, ctx) => {
    events.push({ level, message: message.slice(0, 2000), source_id: ctx?.sourceId ?? null, ref: ctx?.ref ?? null });
    if (level === "error") result.errors.push(message);
  };

  if (!(await acquireLock(sql, run.id, deps.limits.lockLeaseSeconds))) {
    result.status = "skipped";
    await sql`update ais.runs set status = 'skipped', finished_at = now(), error = 'another run holds the lock' where id = ${run.id}`;
    return result;
  }

  try {
    // 1. repository content (topics, evaluations, sources list)
    if (opts.content) {
      try {
        result.content = await syncContent(sql, opts.content, deps.linkCheck, now, log);
      } catch (err) {
        log("error", `content sync failed: ${(err as Error).message}`);
      }
    }

    // Retention: anonymous open counts are only needed for the 7-day top list.
    await sql`delete from ais.tool_opens where opened_on < ${now}::date - 30`.catch((err: Error) => log("warn", `tool_opens cleanup failed: ${err.message}`));

    // 2. ingest each source independently
    const topics = await sql<{ id: string; slug: string; category: string; aliases: string[]; name: string }[]>`
      select id, slug, category, aliases, name from ais.topics where status = 'published'`;
    const matchers = buildMatchers(topics);
    const sources = await sql<SourceRow[]>`
      select * from ais.sources where approved and status <> 'paused' order by id`;
    for (const src of sources) {
      if (opts.sourceIds && !opts.sourceIds.includes(src.id)) continue;
      result.sources.push(await ingestSource(sql, deps, src, matchers, now, log, Boolean(opts.isTest)));
    }

    // 3. validate & publish pending / retryable held items
    await validateAndPublish(sql, deps, now, log, result);

    // 4. Hebrew enrichment (optional, budgeted)
    if (deps.enricher) await enrichPublished(sql, deps, now, log, result);

    // 5. attention signals
    if (deps.collectSignals) {
      try {
        result.signals = await collectSignals(sql, deps, now, log);
      } catch (err) {
        log("warn", `signals failed: ${(err as Error).message}`);
      }
    }

    const failedSources = result.sources.filter((s) => !s.ok).length;
    result.status = result.errors.length === 0 && failedSources === 0 ? "success" : failedSources === result.sources.length && result.sources.length > 0 ? "failed" : "partial";
  } catch (err) {
    result.status = "failed";
    log("error", `run aborted: ${(err as Error).message}`);
  } finally {
    if (events.length) {
      await sql`insert into ais.run_events ${sql(
        events.map((e) => ({ ...e, run_id: run.id })),
        "run_id",
        "level",
        "message",
        "source_id",
        "ref",
      )}`;
    }
    const stats = {
      sources: result.sources,
      published: result.published,
      held: result.held,
      rejected: result.rejected,
      enriched: result.enriched,
      enrichFailed: result.enrichFailed,
      content: result.content ?? null,
      signals: result.signals,
    };
    await sql`update ais.runs set status = ${result.status}, finished_at = ${deps.now()}, stats = ${sql.json(stats as unknown as postgres.JSONValue)},
      error = ${result.errors.length ? result.errors.slice(0, 5).join(" | ") : null} where id = ${run.id}`;
    await releaseLock(sql, run.id);
  }
  return result;
}

// ------------------------------------------------------------------ ingest

async function ingestSource(
  sql: Sql,
  deps: PipelineDeps,
  src: SourceRow,
  matchers: TopicMatcher[],
  now: Date,
  log: Logger,
  isTest: boolean,
): Promise<SourceResult> {
  const out: SourceResult = { sourceId: src.id, ok: false, fetched: 0, inserted: 0 };
  try {
    const headers: Record<string, string> = { accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5" };
    if (src.etag) headers["if-none-match"] = src.etag;
    if (src.last_modified) headers["if-modified-since"] = src.last_modified;
    const res = await fetchWithRetry(deps.fetch, src.url, { headers });
    if (res.status === 304) {
      out.ok = true;
      out.notModified = true;
    } else {
      const xml = await res.text();
      const items = parseFeed(xml).slice(0, src.max_items_per_run);
      out.fetched = items.length;
      const defaultTopic = src.default_topic_slug ? matchers.find((m) => m.slug === src.default_topic_slug) ?? null : null;
      for (const it of items) {
        if (!it.url) {
          log("warn", `item without link skipped: ${it.title.slice(0, 80)}`, { sourceId: src.id });
          continue;
        }
        let url: string;
        try {
          url = canonicalUrl(it.url);
        } catch {
          log("warn", `item with invalid link skipped: ${it.url}`, { sourceId: src.id });
          continue;
        }
        const missingDate = !it.publishedAt;
        const publishedAt = it.publishedAt ?? now; // placeholder only; item is held
        const topic = matchTopic(`${it.title}\n${it.summary}`, matchers) ?? defaultTopic;
        const contentHash = sha256(`${it.title}\n${it.summary}`);
        const inserted = await sql`
          insert into ais.updates (source_id, external_id, dedupe_key, canonical_url, title_original, summary_original,
            published_at, ingested_at, week_start, topic_id, category, status, hold_reason, content_hash, is_test, raw)
          values (${src.id}, ${it.externalId}, ${sha256(url)}, ${url}, ${it.title}, ${it.summary || null},
            ${publishedAt}, ${now}, ${weekStartOf(publishedAt)}, ${topic?.id ?? null}, ${topic?.category ?? src.category},
            ${missingDate ? "held" : "pending"}, ${missingDate ? "bad_date: חסר תאריך פרסום במקור" : null},
            ${contentHash}, ${isTest}, ${sql.json({ rawDate: it.rawDate, externalId: it.externalId })})
          on conflict (dedupe_key) do nothing
          returning id`;
        if (inserted.length) out.inserted++;
      }
    }
    out.ok = true;
    await sql`update ais.sources set last_checked_at = ${now}, last_success_at = ${now}, last_error = null,
      consecutive_failures = 0, status = case when status = 'failing' then 'active' else status end,
      etag = ${res.headers.get("etag") ?? src.etag}, last_modified = ${res.headers.get("last-modified") ?? src.last_modified}
      where id = ${src.id}`;
    log("info", `source ok: fetched ${out.fetched}, new ${out.inserted}${out.notModified ? " (not modified)" : ""}`, { sourceId: src.id });
  } catch (err) {
    const msg = err instanceof HttpError ? err.message : (err as Error).message;
    out.error = msg;
    await sql`update ais.sources set last_checked_at = ${now}, last_error = ${msg}, consecutive_failures = consecutive_failures + 1,
      status = case when consecutive_failures + 1 >= 3 then 'failing' else status end where id = ${src.id}`;
    log("error", `source failed: ${msg}`, { sourceId: src.id });
  }
  return out;
}

// ------------------------------------------------------------------ validate & publish

type PendingRow = {
  id: string;
  title_original: string;
  canonical_url: string;
  published_at: Date;
  attempts: number;
  hold_reason: string | null;
  approved: boolean;
  source_status: string;
  allowed_domains: string[];
};

async function validateAndPublish(sql: Sql, deps: PipelineDeps, now: Date, log: Logger, result: RunResult) {
  const rows = await sql<PendingRow[]>`
    select u.id, u.title_original, u.canonical_url, u.published_at, u.attempts, u.hold_reason,
           s.approved, s.status as source_status, s.allowed_domains
    from ais.updates u join ais.sources s on s.id = u.source_id
    where (u.status = 'pending' or (u.status = 'held' and (u.next_attempt_at is null or u.next_attempt_at <= ${now})))
      and u.attempts < ${deps.limits.maxUpdateAttempts}
    order by u.published_at desc
    limit 200`;

  const queue = [...rows];
  const worker = async () => {
    while (queue.length) {
      const r = queue.shift()!;
      const issues: Issue[] = [];
      if (r.hold_reason?.startsWith("bad_date")) {
        issues.push({ code: "bad_date", message: "חסר תאריך פרסום במקור", retryable: true });
      } else {
        issues.push(
          ...validateUpdateFields(
            {
              title: r.title_original,
              url: r.canonical_url,
              publishedAt: new Date(r.published_at),
              source: { approved: r.approved, status: r.source_status, allowed_domains: r.allowed_domains },
            },
            now,
          ),
        );
      }
      let linkStatus: number | null = null;
      if (issues.length === 0) {
        const lc = await deps.linkCheck(r.canonical_url);
        linkStatus = lc.status;
        if (!lc.ok) issues.push({ code: "link_unavailable", message: `הקישור למקור אינו זמין (${lc.status ?? lc.note})`, retryable: lc.retryable });
      }
      const attempts = r.attempts + 1;
      if (issues.length === 0) {
        await sql.begin(async (tx) => {
          await tx`update ais.updates set status = 'published', hold_reason = null, attempts = ${attempts}, link_status = ${linkStatus},
            link_checked_at = ${now}, site_published_at = ${now}, next_attempt_at = null where id = ${r.id}`;
          await tx`insert into ais.claims (subject_type, subject_id, text, evidence_url, evidence_quote, verified, checked_at)
            values ('update', ${r.id}, ${r.title_original}, ${r.canonical_url}, ${r.title_original}, true, ${now})`;
        });
        result.published++;
      } else {
        const retryable = issues.every((i) => i.retryable) && attempts < deps.limits.maxUpdateAttempts;
        const status = retryable ? "held" : "rejected";
        const nextAttempt = new Date(now.getTime() + 6 * 3600_000 * attempts);
        await sql`update ais.updates set status = ${status}, hold_reason = ${summarizeIssues(issues)}, attempts = ${attempts},
          link_status = ${linkStatus}, link_checked_at = ${linkStatus === null ? null : now},
          next_attempt_at = ${retryable ? nextAttempt : null} where id = ${r.id}`;
        if (status === "held") result.held++;
        else result.rejected++;
        log("warn", `update ${status}: ${summarizeIssues(issues)}`, { ref: r.canonical_url });
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}

// ------------------------------------------------------------------ enrichment

async function enrichPublished(sql: Sql, deps: PipelineDeps, now: Date, log: Logger, result: RunResult) {
  const day = now.toISOString().slice(0, 10);
  const [usage] = await sql<{ used: string }[]>`
    select coalesce(sum(input_tokens + output_tokens), 0)::text as used from ais.api_usage where day = ${day} and provider = 'anthropic'`;
  let used = Number(usage.used);
  if (used >= deps.limits.dailyTokenBudget) {
    log("info", "enrichment skipped: daily token budget reached");
    return;
  }
  const rows = await sql<{ id: string; title_original: string; summary_original: string | null; canonical_url: string; publisher: string; enrichment_attempts: number }[]>`
    select u.id, u.title_original, u.summary_original, u.canonical_url, s.publisher, u.enrichment_attempts
    from ais.updates u join ais.sources s on s.id = u.source_id
    where u.status = 'published' and u.enrichment_status = 'pending' and u.enrichment_attempts < ${deps.limits.maxEnrichAttempts}
    order by u.published_at desc
    limit ${deps.limits.maxEnrichPerRun}`;
  for (const r of rows) {
    if (used >= deps.limits.dailyTokenBudget) break;
    const src = { title: r.title_original, summary: r.summary_original ?? "" };
    const res = await deps.enricher!.enrich({ ...src, url: r.canonical_url, publisher: r.publisher });
    if (res.usage) {
      used += res.usage.input + res.usage.output;
      await sql`insert into ais.api_usage (day, provider, requests, input_tokens, output_tokens)
        values (${day}, 'anthropic', 1, ${res.usage.input}, ${res.usage.output})
        on conflict (day, provider) do update set requests = ais.api_usage.requests + 1,
          input_tokens = ais.api_usage.input_tokens + excluded.input_tokens, output_tokens = ais.api_usage.output_tokens + excluded.output_tokens`;
    }
    const attempts = r.enrichment_attempts + 1;
    if (!res.ok) {
      const final = !res.retryable || attempts >= deps.limits.maxEnrichAttempts;
      await sql`update ais.updates set enrichment_status = ${final ? "failed" : "pending"}, enrichment_error = ${res.error}, enrichment_attempts = ${attempts} where id = ${r.id}`;
      result.enrichFailed++;
      log("warn", `enrichment failed: ${res.error}`, { ref: r.canonical_url });
      continue;
    }
    const check = verifyEnrichment(res.data, src);
    if (!check.ok) {
      // never replace the published (source-based) text with unverified claims
      const final = attempts >= deps.limits.maxEnrichAttempts;
      await sql`update ais.updates set enrichment_status = ${final ? "failed" : "pending"}, enrichment_attempts = ${attempts},
        enrichment_error = ${`unsupported claims: ${check.failed.join(" | ").slice(0, 500)}`} where id = ${r.id}`;
      result.enrichFailed++;
      log("warn", "enrichment rejected: quotes not found in source", { ref: r.canonical_url });
      continue;
    }
    await sql.begin(async (tx) => {
      await tx`update ais.updates set title_he = ${res.data.title_he}, summary_he = ${res.data.summary_he},
        enrichment_status = 'done', enrichment_error = null, enrichment_attempts = ${attempts} where id = ${r.id}`;
      for (const c of res.data.claims) {
        await tx`insert into ais.claims (subject_type, subject_id, text, evidence_url, evidence_quote, verified, checked_at)
          values ('update', ${r.id}, ${c.text_he}, ${r.canonical_url}, ${c.source_quote}, true, ${now})`;
      }
    });
    result.enriched++;
  }
}

// ------------------------------------------------------------------ signals

async function collectSignals(sql: Sql, deps: PipelineDeps, now: Date, log: Logger): Promise<number> {
  const topics = await sql<{ id: string; repo: string }[]>`select id, repo from ais.topics where status = 'published' and repo is not null`;
  const day = now.toISOString().slice(0, 10);
  let n = 0;
  for (const t of topics) {
    const url = `https://api.github.com/repos/${t.repo}`;
    try {
      const headers: Record<string, string> = { accept: "application/vnd.github+json" };
      if (deps.githubToken) headers.authorization = `Bearer ${deps.githubToken}`;
      const res = await fetchWithRetry(deps.fetch, url, { headers, retries: 1, timeoutMs: 8000 });
      const body = (await res.json()) as { stargazers_count?: number };
      if (typeof body.stargazers_count !== "number") continue;
      await sql`insert into ais.signals (topic_id, kind, value, measured_on, source_url)
        values (${t.id}, 'github_stars', ${body.stargazers_count}, ${day}, ${`https://github.com/${t.repo}`})
        on conflict (topic_id, kind, measured_on) do update set value = excluded.value`;
      n++;
    } catch (err) {
      log("warn", `signal ${t.repo}: ${(err as Error).message}`);
    }
  }
  return n;
}
