# Content model

All editorial content is JSON in `content/`, validated by zod schemas in `src/lib/content-schema.ts` and synced to Postgres on every pipeline run.

## Topic (`content/topics/<slug>.json`)
Type: `tool | capability | agent | workflow`. Key fields:

| Field | Purpose |
|---|---|
| `goal`, `audience`, `example_task` | One-sentence goal, who it's for, a concrete task |
| `outcome`, `start_needs[]`, `time_to_start` | First-glance card: what you get, what you need, how long |
| `free_tier` | Dated fact + `available: yes|limited|no` |
| `cta {label,url,kind}` | One direct next action: `open` the tool, `setup`, or `copy` a prompt |
| `quickstart` | Sample input, 2–6 steps, expected output, optional prompt, real example `{url, basis}` |
| `data_notice` | What is sent to which service, policy link, `verified` flag — shown before the action |
| `steps[]`, `setup`, `verification` | Full guide |
| `examples[]` | Each states `basis: docs|run`; `run` requires `run_log` |
| `pricing`, `availability` | Dated facts; `verified` needs `source_url` + `checked_at`, else shown as "טרם אומת" |
| `sources[]`, `claims[]` | Every claim cites a URL that is listed in `sources` with a verbatim quote |

Versioning: each distinct content hash becomes a new `topic_versions` row. It publishes only if every URL passes the link check; otherwise it is `held` with a reason and the previous version stays live. Roll back with `npm run content:rollback <slug> [version]`.

## Task (`content/tasks.json`)
`id, name, description, icon, keywords[], featured, sort_order, picks[] {topic, why, prompt?}`. Picks are the candidate tools for the task; their order on the site comes from the ranking (unrated picks keep editorial order). Free-text search on the home page matches name/keywords/description locally — no API cost.

## Update (pipeline)
Dated item from an approved feed, linked to a topic by alias match or the source default. Stored: canonical URL (dedupe key), original title/summary, source publication date (`published_at`, decides the week), ingestion date, status and hold reason. Weeks run Sunday 00:00 → Sunday, Asia/Jerusalem.

## Evaluation (`content/evaluations.json`)
Per topic × task: five component scores, rationale, evidence links, date, method version. See `ranking.md`.
