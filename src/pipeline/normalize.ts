import { createHash } from "node:crypto";

const TRACKING_PARAMS = /^(utm_[a-z]+|ref|ref_src|fbclid|gclid|mc_cid|mc_eid)$/i;

/** Canonical form used for de-duplication: https, lower-case host, no tracking params, no fragment, no trailing slash. */
export function canonicalUrl(raw: string): string {
  const u = new URL(raw.trim());
  if (u.protocol === "http:") u.protocol = "https:";
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
  u.hash = "";
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) u.searchParams.delete(key);
  }
  u.searchParams.sort();
  if (u.pathname.length > 1 && u.pathname.endsWith("/")) u.pathname = u.pathname.replace(/\/+$/, "");
  return u.toString();
}

export function hostOf(raw: string): string {
  return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
}

/** True if `url`'s host equals or is a subdomain of one of the allowed domains. */
export function isAllowedHost(url: string, allowed: string[]): boolean {
  let host: string;
  try {
    host = hostOf(url);
  } catch {
    return false;
  }
  return allowed.some((d) => {
    const dom = d.toLowerCase().replace(/^www\./, "");
    return host === dom || host.endsWith(`.${dom}`);
  });
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z#0-9]+);/gi, (m, e) => ENTITIES[e.toLowerCase()] ?? m);
}

/** Feed content is untrusted: reduce it to plain text. */
export function toPlainText(html: string | undefined | null, maxLen = 1200): string {
  if (!html) return "";
  let s = String(html)
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n[\s]*/g, "\n")
    .trim();
  if (s.length > maxLen) s = `${s.slice(0, maxLen).replace(/\s+\S*$/, "")}…`;
  return s;
}

/** Parse a feed date. Returns null when missing/invalid. */
export function parseFeedDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const d = new Date(String(raw).trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

/** Lower-case, collapse whitespace, unify quotes — for evidence matching. */
export function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}
