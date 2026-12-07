/* Vercel build hook (package.json "vercel-build"): apply pending migrations on PRODUCTION builds only,
 * so a deploy never serves code that expects a newer schema. Preview builds never touch the database. */
import { execSync } from "node:child_process";
import { closeSql, isDbConfigured } from "../src/lib/db";
import { migrate } from "./migrate";

async function main() {
  if (process.env.VERCEL_ENV === "production" && isDbConfigured()) {
    await migrate();
    await closeSql();
  } else {
    console.log(`skip migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, db=${isDbConfigured() ? "set" : "unset"})`);
  }
  execSync("next build", { stdio: "inherit" });
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
