/* End-to-end check against a deployed site.
 *   npm run verify:site -- https://ai-signal.vercel.app
 * Checks every screen renders, /api/status reports a recent source check, and a published update appears in its week.
 */
const base = (process.argv[2] || process.env.SITE_URL || "").replace(/\/$/, "");
if (!base) {
  console.error("usage: verify:site <base-url>");
  process.exit(1);
}

async function get(path: string, init?: RequestInit) {
  const res = await fetch(base + path, { redirect: "follow", ...init });
  return { status: res.status, text: await res.text() };
}

async function main() {
  const failures: string[] = [];
  const check = (ok: boolean, msg: string) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
    if (!ok) failures.push(msg);
  };
  for (const [path, marker] of [
    ["/", "מה אפשר לנסות היום"],
    ["/c/install-ai-app", "בואו ננסה"],
    ["/do/summarize-pdf", "פתח את הכלי"],
    ["/week", "מה חדש השבוע"],
    ["/rankings", "דירוג כלים לפי משימה"],
    ["/archive", "ארכיון"],
    ["/topics/claude-code", "Claude Code"],
  ] as const) {
    const r = await get(path);
    check(r.status === 200 && r.text.includes(marker) && r.text.includes('dir="rtl"'), `${path} renders (HTTP ${r.status})`);
  }
  const s = await get("/api/status", process.env.ADMIN_TOKEN ? { headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}` } } : undefined);
  const status = JSON.parse(s.text);
  check(s.status === 200 && status.ok, "/api/status ok");
  const last = status.last_source_check_at ? new Date(status.last_source_check_at) : null;
  check(Boolean(last && Date.now() - last.getTime() < 36 * 3600_000), `last source check within 36h (${status.last_source_check_at})`);
  check(status.published_topics >= 6, `published topics: ${status.published_topics}`);
  check(status.published_updates > 0, `published updates: ${status.published_updates}`);
  const archive = await get("/archive");
  check(/פורסם במקור/.test(archive.text), "archive shows at least one published update");
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed`);
    process.exitCode = 1;
  } else console.log("\nall checks passed");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
