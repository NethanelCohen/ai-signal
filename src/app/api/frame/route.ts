import { connection } from "next/server";
import { getCapability } from "@/lib/capabilities";
import { frameAllowed, guideOpenUrls } from "@/lib/frame";

const TTL = 12 * 60 * 60 * 1000;
const memo = new Map<string, { ok: boolean; at: number }>();

async function check(url: string, origin: string): Promise<boolean> {
  const hit = memo.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.ok;
  let ok = false;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; AISignal-FrameCheck/1.0)", accept: "text/html" },
    });
    // A redirect to another host (sign-in or marketing page) means signed-in users get a different
    // page with its own headers, so only trust the verdict when the page is served where it was asked.
    const sameHost = new URL(res.url || url).hostname === new URL(url).hostname;
    ok = res.ok && sameHost && frameAllowed(res.headers, origin);
    await res.body?.cancel();
  } catch {
    ok = false; // unknown -> open outside the site
  }
  memo.set(url, { ok, at: Date.now() });
  return ok;
}

/**
 * Which "open" links of a capability's guide can be shown inside the site (iframe).
 * Only URLs listed in content/capabilities.json are fetched, so this is not an open proxy.
 */
export async function GET(req: Request) {
  await connection();
  const reqUrl = new URL(req.url);
  const cap = getCapability(reqUrl.searchParams.get("slug") ?? "");
  if (!cap) return Response.json({ error: "unknown capability" }, { status: 404 });
  const urls = guideOpenUrls(cap);
  const results = await Promise.all(urls.map(async (u) => [u, await check(u, reqUrl.origin)] as const));
  return Response.json(
    { embeddable: Object.fromEntries(results) },
    { headers: { "cache-control": "public, s-maxage=43200, stale-while-revalidate=86400" } },
  );
}
