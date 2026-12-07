# AI Signal

אתר בעברית שעוזר לבחור כלי AI עדכני למשימה ולהתחיל לעבוד תוך דקות: המלצות מנומקות לפי משימה, מדריכי התחלה מהירה עם דוגמה אמיתית, עדכונים שבועיים ממקורות רשמיים, דירוג וארכיון.

- Stack: Next.js 16 (App Router), TypeScript, Postgres (Supabase Free), Vercel Hobby (site + daily cron), GitHub Actions (CI).
- Docs: [content model](docs/content-model.md) · [ranking](docs/ranking.md) · [sources](docs/sources.md) · [operations, services & quotas](docs/operations.md)
- Repo rules for agents: [CLAUDE.md](CLAUDE.md)

## Local development
```bash
npm ci
cp .env.example .env.local            # set DATABASE_URL
npm run db:migrate
npm run seed:preview                   # only for a *_dev database: real content + demo updates, no network
npm run dev
```
Tests: `TEST_DATABASE_URL=postgres://…/aisignal_test npm run ci`.
