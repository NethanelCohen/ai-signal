import type { Capability } from "./capabilities";

/** The "open" links of a capability's guide (the only URLs the frame check will fetch). */
export function guideOpenUrls(cap: Pick<Capability, "guide">): string[] {
  const urls = cap.guide.steps.flatMap((s) => (s.action?.kind === "open" ? [s.action.url] : []));
  return [...new Set(urls)];
}

const SOURCE = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:]+)(?::(\d+|\*))?(?:\/.*)?$/i;

/** Does one CSP host-source (e.g. `https://*.example.com`, `*`, `https:`) match our origin? */
const hostMatches = (src: string, origin: URL): boolean => {
  if (src === "*") return true;
  if (/^[a-z][a-z0-9+.-]*:$/i.test(src)) return origin.protocol === src.toLowerCase();
  const m = src.match(SOURCE);
  if (!m) return false;
  const [, scheme, wild, host] = m;
  if (scheme && `${scheme.toLowerCase()}:` !== origin.protocol) return false;
  const h = host.toLowerCase();
  if (h === "*") return true;
  return wild ? origin.hostname.endsWith(`.${h}`) : origin.hostname === h;
};

/**
 * Whether a page with these response headers may be shown in an iframe on `siteOrigin`.
 * CSP frame-ancestors wins over X-Frame-Options (as in browsers). Unknown/obsolete values count as blocked.
 */
export function frameAllowed(headers: Headers, siteOrigin: string): boolean {
  const origin = new URL(siteOrigin);
  const csp = headers.get("content-security-policy");
  if (csp) {
    const policies = csp.split(",");
    const directives = policies
      .map((p) => p.split(";").map((d) => d.trim()).find((d) => /^frame-ancestors(\s|$)/i.test(d)))
      .filter((d): d is string => Boolean(d));
    if (directives.length) {
      return directives.every((d) => {
        const sources = d.split(/\s+/).slice(1);
        return sources.some((src) => !src.startsWith("'") && hostMatches(src, origin));
      });
    }
  }
  const xfo = headers.get("x-frame-options");
  if (xfo && xfo.trim()) return false; // DENY, SAMEORIGIN, ALLOW-FROM (obsolete) -> blocked for us
  return true;
}
