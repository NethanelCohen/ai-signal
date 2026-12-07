-- Anonymous "tool opened" measurement for the dashboard's top-5.
-- Stores only: which published tool, which day (Asia/Jerusalem), and a per-day visitor key
-- (sha256 of a random browser id + day, so it cannot be linked across days). No IP, no task text.
create table ais.tool_opens (
  slug text not null references ais.topics (slug) on delete cascade,
  opened_on date not null,
  visitor_key text not null check (visitor_key ~ '^[0-9a-f]{64}$'),
  primary key (slug, opened_on, visitor_key)
);
alter table ais.tool_opens enable row level security;
revoke all on ais.tool_opens from public;

-- Public sees only 7-day aggregates (view runs with owner rights; raw rows stay private).
create view ais.tool_open_counts_7d as
  select slug, count(*)::int as opens
  from ais.tool_opens
  where opened_on > (now() at time zone 'Asia/Jerusalem')::date - 7
  group by slug;
revoke all on ais.tool_open_counts_7d from public;
grant select on ais.tool_open_counts_7d to ais_public;
