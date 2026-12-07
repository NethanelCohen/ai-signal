/* Seed an ISOLATED local/preview database for UI checks without network access.
 * Content (topics, tasks, evaluations) is the real repository content; links are assumed reachable
 * and feeds are replaced by three clearly-labelled demo items. Refuses to run unless the database
 * name ends with _dev or _preview, so it can never touch production.
 *   DATABASE_URL=postgres://.../aisignal_dev npm run seed:preview
 */
import { closeSql, getSql } from "../src/lib/db";
import { migrate } from "./migrate";
import { runPipeline } from "../src/pipeline/run";
import { contentBundle } from "../content";

const url = process.env.DATABASE_URL ?? "";
if (!/_(dev|preview)(\?|$)/.test(url)) {
  console.error("Refusing: DATABASE_URL must point to a database whose name ends with _dev or _preview");
  process.exit(1);
}

const now = new Date();
const iso = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600_000).toUTCString();
const feed = (items: { title: string; link: string; date: string; description: string }[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>demo</title>${items
    .map((i) => `<item><title>${i.title}</title><link>${i.link}</link><guid>${i.link}</guid><pubDate>${i.date}</pubDate><description>${i.description}</description></item>`)
    .join("")}</channel></rss>`;

const feeds: Record<string, string> = {
  "https://openai.com/news/rss.xml": feed([
    { title: "[Preview demo] Codex CLI update", link: "https://openai.com/news/preview-demo-codex", date: iso(20), description: "Demo item for local UI checks only." },
  ]),
  "https://github.blog/changelog/label/copilot/feed/": feed([
    { title: "[Preview demo] Copilot coding agent improvement", link: "https://github.blog/changelog/preview-demo-agent", date: iso(30), description: "Demo item for local UI checks only." },
  ]),
  "https://huggingface.co/blog/feed.xml": feed([
    { title: "[Preview demo] Running local models with Ollama", link: "https://huggingface.co/blog/preview-demo-local", date: iso(50), description: "Demo item for local UI checks only." },
  ]),
};

async function main() {
  await migrate(undefined, true);
  const result = await runPipeline(
    getSql(),
    {
      fetch: async (u: string) => new Response(feeds[u] ?? "", { status: feeds[u] ? 200 : 404 }),
      now: () => new Date(),
      linkCheck: async () => ({ ok: true, status: 200, retryable: false }),
      enricher: null,
      limits: { maxEnrichPerRun: 0, dailyTokenBudget: 0, maxUpdateAttempts: 5, maxEnrichAttempts: 3, lockLeaseSeconds: 600 },
      collectSignals: false,
    },
    { trigger: "cli", content: contentBundle },
  );
  console.log(result.status, { published: result.published, held: result.held, content: result.content });
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeSql());
