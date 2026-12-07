# Operations

## Services (all free tiers — no paid service without the owner's explicit approval)
Quotas checked 2026-12-07. Re-check before relying on them.

| Service | Used for | Known free quota | When the quota is reached |
|---|---|---|---|
| Vercel Hobby | Site, API routes, daily cron | Cron: once per day per job, timing ±59 min; functions up to 300 s; monthly usage allotments | Hobby does not bill overage; usage beyond allotments can pause the project until the period resets. Site would be unavailable; data is safe in the DB. |
| Supabase Free | Postgres | 500 MB DB, 5 GB egress, 2 active projects; paused after 1 week without activity | DB goes read-only/limited near size cap; the daily run keeps it active. Free plan has no overage billing. |
| GitHub (Free) | Code, CI (Actions) | Private repos: included usage worth $12/month (~2,000 Linux minutes) | Without a payment method, Actions are blocked (not billed). CI uses ~3–5 min per push. |
| GitHub REST API | Star-count signals | 60 req/h anonymous, more with `GITHUB_TOKEN` | Signals are skipped; nothing else is affected. |
| Claude API | Hebrew summaries (optional) | **Not free — billed separately from a Claude plan** | Disabled (`ENRICHMENT_ENABLED=false`). Site shows the original English title/summary. |

## Daily run
- Functions run in `syd1` (vercel.json `regions`), next to the Supabase database (ap-southeast-2); Hobby allows one region. If the database moves, change this too.
- Vercel Cron calls `GET /api/cron/daily` once a day (`vercel.json`, 03:17 UTC ≈ 05:17/06:17 Israel) with `Authorization: Bearer $CRON_SECRET`.
- Manual run: `curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://<site>/api/admin/run[?source=<id>]`, or locally `npm run pipeline:run`.
- Overlapping runs: a lease lock in `ais.locks`; the second run records status `skipped`. Duplicates are prevented by a unique canonical-URL key.
- Run status: `GET /api/status` (public summary; with the admin token: runs, sources, held items). Locally: `npm run status`.
- Held items are retried with backoff (6 h × attempts, max 5), then rejected. A failing source never blocks the others.

## Deploy
- Production builds run `npm run vercel-build`: applies pending migrations (production only), then `next build`. Preview deployments never migrate.
- Env vars (Vercel → Settings → Environment Variables): `DATABASE_URL` (Supabase transaction pooler URI) or `POSTGRES_URL` via the Vercel⇄Supabase integration, `CRON_SECRET`, `ADMIN_TOKEN` (random, ≥16 chars). Optional: `GITHUB_TOKEN`.
- After deploy: `npm run verify:site https://<site>`.

## Restore
- Topic content: `npm run content:rollback <slug> [version]`.
- An update can be retracted by setting `status='retracted'` (hidden from the public by RLS).
