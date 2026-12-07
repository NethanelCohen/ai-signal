-- AI Signal — initial schema.
-- All application tables live in schema "ais" (not exposed by Supabase's REST API).
-- Public website reads run as role "ais_public" (SET LOCAL ROLE) and are limited by RLS
-- to published content. The pipeline writes as the connection owner.

create schema if not exists ais;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'ais_public') then
    create role ais_public nologin;
  end if;
end $$;

-- allow the connecting (owner) role to switch into the read-only role
grant ais_public to current_user;

-- ---------------------------------------------------------------- sources
create table ais.sources (
  id                  text primary key,
  name                text not null,
  publisher           text not null,
  url                 text not null,
  homepage            text not null,
  kind                text not null check (kind in ('rss','atom','github_releases')),
  category            text not null,
  allowed_domains     text[] not null,
  approved            boolean not null default true,
  status              text not null default 'active' check (status in ('active','paused','failing')),
  default_topic_slug  text,
  max_items_per_run   int not null default 30,
  etag                text,
  last_modified       text,
  last_checked_at     timestamptz,
  last_success_at     timestamptz,
  last_error          text,
  consecutive_failures int not null default 0,
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------- topics
create table ais.topics (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique,
  type                  text not null check (type in ('tool','capability','agent','workflow')),
  category              text not null,
  tags                  text[] not null default '{}',
  aliases               text[] not null default '{}',
  name                  text not null,
  repo                  text,
  status                text not null default 'draft' check (status in ('draft','published','held')),
  published_version_id  uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table ais.topic_versions (
  id            uuid primary key default gen_random_uuid(),
  topic_id      uuid not null references ais.topics(id) on delete cascade,
  version       int not null,
  content       jsonb not null,
  content_hash  text not null,
  status        text not null check (status in ('pending','published','held','superseded')),
  hold_reason   text,
  validation    jsonb,
  created_by    text not null,
  created_at    timestamptz not null default now(),
  published_at  timestamptz,
  unique (topic_id, version),
  unique (topic_id, content_hash)
);

alter table ais.topics
  add constraint topics_published_version_fk
  foreign key (published_version_id) references ais.topic_versions(id);

-- ---------------------------------------------------------------- updates (dated news items)
create table ais.updates (
  id                 uuid primary key default gen_random_uuid(),
  source_id          text not null references ais.sources(id),
  external_id        text,
  dedupe_key         text not null unique,
  canonical_url      text not null,
  title_original     text not null,
  summary_original   text,
  title_he           text,
  summary_he         text,
  published_at       timestamptz not null,   -- date published at the source
  ingested_at        timestamptz not null default now(), -- when AI Signal discovered it
  week_start         date not null,           -- Sunday (Asia/Jerusalem) of published_at
  topic_id           uuid references ais.topics(id),
  category           text not null,
  status             text not null default 'pending' check (status in ('pending','published','held','rejected','retracted')),
  hold_reason        text,
  attempts           int not null default 0,
  next_attempt_at    timestamptz,
  link_status        int,
  link_checked_at    timestamptz,
  enrichment_status  text not null default 'pending' check (enrichment_status in ('pending','done','failed','skipped')),
  enrichment_error   text,
  enrichment_attempts int not null default 0,
  content_hash       text not null,
  site_published_at  timestamptz,
  is_test            boolean not null default false,
  raw                jsonb
);
create index updates_week_idx on ais.updates (week_start desc, published_at desc);
create index updates_status_idx on ais.updates (status);
create index updates_topic_idx on ais.updates (topic_id);

-- evidence for every material statement (update summaries, topic versions, evaluations)
create table ais.claims (
  id            uuid primary key default gen_random_uuid(),
  subject_type  text not null check (subject_type in ('update','topic_version','evaluation')),
  subject_id    uuid not null,
  text          text not null,
  evidence_url  text not null,
  evidence_quote text,
  verified      boolean not null,
  checked_at    timestamptz not null default now()
);
create index claims_subject_idx on ais.claims (subject_type, subject_id);

-- ---------------------------------------------------------------- ranking
create table ais.tasks (
  id        text primary key,
  name      text not null,
  category  text not null,
  description text not null,
  icon        text not null default 'spark',
  keywords    text[] not null default '{}',  -- synonyms for task search ("מה אתה רוצה לעשות?")
  featured    boolean not null default false,
  picks       jsonb not null default '[]',   -- [{topic, why, prompt?}] recommended topics for this task
  sort_order  int not null default 100
);

create table ais.scoring_methods (
  version     text primary key,
  weights     jsonb not null,
  description text not null,
  active      boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index scoring_one_active on ais.scoring_methods (active) where active;

create table ais.evaluations (
  id              uuid primary key default gen_random_uuid(),
  topic_id        uuid not null references ais.topics(id),
  task_id         text not null references ais.tasks(id),
  scores          jsonb not null,     -- {usefulness, quality, ease, value, maturity} 0-100
  rationale       text not null,
  evidence        jsonb not null,     -- [{title,url}]
  evaluated_at    date not null,
  method_version  text not null references ais.scoring_methods(version),
  status          text not null default 'published' check (status in ('published','held')),
  hold_reason     text,
  content_hash    text not null unique,
  created_at      timestamptz not null default now()
);
create index evaluations_lookup on ais.evaluations (task_id, topic_id, evaluated_at desc);

-- measurable, dated attention signals (kept separate from recommendation scores)
create table ais.signals (
  id          bigserial primary key,
  topic_id    uuid not null references ais.topics(id),
  kind        text not null,
  value       numeric not null,
  measured_on date not null,
  source_url  text not null,
  unique (topic_id, kind, measured_on)
);

-- ---------------------------------------------------------------- operations
create table ais.runs (
  id           uuid primary key default gen_random_uuid(),
  trigger      text not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null default 'running' check (status in ('running','success','partial','failed','skipped')),
  stats        jsonb not null default '{}',
  error        text
);
create index runs_started_idx on ais.runs (started_at desc);

create table ais.run_events (
  id        bigserial primary key,
  run_id    uuid not null references ais.runs(id) on delete cascade,
  at        timestamptz not null default now(),
  level     text not null check (level in ('info','warn','error')),
  source_id text,
  ref       text,
  message   text not null
);

-- pooler-safe lease lock (advisory locks do not survive transaction pooling)
create table ais.locks (
  name        text primary key,
  holder      uuid,
  expires_at  timestamptz not null default 'epoch'
);
insert into ais.locks (name) values ('daily-run');

create table ais.api_usage (
  day            date not null,
  provider       text not null,
  requests       int not null default 0,
  input_tokens   bigint not null default 0,
  output_tokens  bigint not null default 0,
  primary key (day, provider)
);


-- ---------------------------------------------------------------- public read access (RLS)
alter table ais.sources         enable row level security;
alter table ais.topics          enable row level security;
alter table ais.topic_versions  enable row level security;
alter table ais.updates         enable row level security;
alter table ais.claims          enable row level security;
alter table ais.tasks           enable row level security;
alter table ais.scoring_methods enable row level security;
alter table ais.evaluations     enable row level security;
alter table ais.signals         enable row level security;
alter table ais.runs            enable row level security;
alter table ais.run_events      enable row level security;
alter table ais.locks           enable row level security;
alter table ais.api_usage       enable row level security;

revoke all on all tables in schema ais from public;
grant usage on schema ais to ais_public;

grant select (id, name, publisher, url, homepage, kind, category, status, last_checked_at, last_success_at)
  on ais.sources to ais_public;
create policy pub_sources on ais.sources for select to ais_public using (approved);

grant select on ais.topics to ais_public;
create policy pub_topics on ais.topics for select to ais_public using (status = 'published');

grant select on ais.topic_versions to ais_public;
create policy pub_topic_versions on ais.topic_versions for select to ais_public using (status in ('published','superseded'));

grant select (id, source_id, canonical_url, title_original, summary_original, title_he, summary_he,
              published_at, ingested_at, week_start, topic_id, category, status, enrichment_status, site_published_at)
  on ais.updates to ais_public;
create policy pub_updates on ais.updates for select to ais_public using (status = 'published' and not is_test);

grant select on ais.claims to ais_public;
create policy pub_claims on ais.claims for select to ais_public using (verified);

grant select on ais.tasks to ais_public;
create policy pub_tasks on ais.tasks for select to ais_public using (true);

grant select on ais.scoring_methods to ais_public;
create policy pub_scoring on ais.scoring_methods for select to ais_public using (true);

grant select on ais.evaluations to ais_public;
create policy pub_evaluations on ais.evaluations for select to ais_public using (status = 'published');

grant select on ais.signals to ais_public;
create policy pub_signals on ais.signals for select to ais_public using (true);

-- public, minimal operational status (owner-rights view, exposes only timestamps and status)
create view ais.public_status as
  select
    (select max(last_checked_at) from ais.sources where approved) as last_source_check_at,
    (select max(finished_at) from ais.runs where status in ('success','partial') and trigger <> 'test') as last_run_finished_at,
    (select status from ais.runs where trigger <> 'test' and finished_at is not null order by started_at desc limit 1) as last_run_status;
grant select on ais.public_status to ais_public;
