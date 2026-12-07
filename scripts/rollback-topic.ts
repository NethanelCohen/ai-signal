/* Restore an earlier published version of a topic.
 *   npm run content:rollback -- <slug>            # previous published version
 *   npm run content:rollback -- <slug> <version>  # specific version number
 */
import { closeSql, getSql } from "../src/lib/db";

async function main() {
  const [slug, versionArg] = process.argv.slice(2);
  if (!slug) throw new Error("usage: content:rollback <slug> [version]");
  const sql = getSql();
  const [topic] = await sql<{ id: string; published_version_id: string | null }[]>`select id, published_version_id from ais.topics where slug = ${slug}`;
  if (!topic) throw new Error(`unknown topic ${slug}`);
  const candidates = await sql<{ id: string; version: number }[]>`
    select id, version from ais.topic_versions where topic_id = ${topic.id} and status in ('published','superseded') order by version desc`;
  const current = candidates.find((c) => c.id === topic.published_version_id);
  const target = versionArg ? candidates.find((c) => c.version === Number(versionArg)) : candidates.find((c) => current && c.version < current.version);
  if (!target) throw new Error("no earlier published version to restore");
  await sql.begin(async (tx) => {
    await tx`update ais.topic_versions set status = 'superseded' where topic_id = ${topic.id} and status = 'published'`;
    await tx`update ais.topic_versions set status = 'published' where id = ${target.id}`;
    await tx`update ais.topics set published_version_id = ${target.id}, updated_at = now() where id = ${topic.id}`;
  });
  console.log(`${slug}: live version is now ${target.version} (was ${current?.version ?? "none"})`);
  console.log("note: the next content sync republishes the repository version if it differs; revert the content file in git to keep the rollback.");
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => closeSql());
