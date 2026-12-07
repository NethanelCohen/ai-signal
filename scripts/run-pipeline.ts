/* Run the daily pipeline once from the command line (uses DATABASE_URL and the same code as the cron route).
 *   npm run pipeline:run                 # all sources
 *   npm run pipeline:run -- openai-news  # only these sources (content sync still runs)
 */
import { closeSql, getSql } from "../src/lib/db";
import { runPipeline } from "../src/pipeline/run";
import { defaultDeps } from "../src/pipeline/deps";
import { contentBundle } from "../content";

async function main() {
  const sourceIds = process.argv.slice(2).filter((a) => /^[a-z0-9-]+$/.test(a));
  const result = await runPipeline(getSql(), defaultDeps(), { trigger: "cli", content: contentBundle, sourceIds: sourceIds.length ? sourceIds : undefined });
  console.log(JSON.stringify(result, null, 2));
  if (result.status === "failed") process.exitCode = 1;
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeSql());
