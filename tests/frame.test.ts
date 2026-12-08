import { describe, expect, it } from "vitest";
import { frameAllowed, guideOpenUrls } from "@/lib/frame";
import { liveCapabilities } from "@/lib/capabilities";

const SITE = "https://ai-signal-kappa.vercel.app";
const h = (o: Record<string, string>) => new Headers(o);

describe("frameAllowed", () => {
  it("allows pages without framing headers", () => {
    expect(frameAllowed(h({}), SITE)).toBe(true);
  });
  it("blocks X-Frame-Options DENY / SAMEORIGIN / ALLOW-FROM", () => {
    for (const v of ["DENY", "SAMEORIGIN", "ALLOW-FROM https://x.com"]) expect(frameAllowed(h({ "x-frame-options": v }), SITE)).toBe(false);
  });
  it("blocks frame-ancestors 'self' / 'none' and other hosts", () => {
    expect(frameAllowed(h({ "content-security-policy": "default-src 'self'; frame-ancestors 'self'" }), SITE)).toBe(false);
    expect(frameAllowed(h({ "content-security-policy": "frame-ancestors 'none'" }), SITE)).toBe(false);
    expect(frameAllowed(h({ "content-security-policy": "frame-ancestors https://example.com" }), SITE)).toBe(false);
  });
  it("allows frame-ancestors that include us, even when X-Frame-Options is also set", () => {
    expect(frameAllowed(h({ "content-security-policy": "frame-ancestors *" }), SITE)).toBe(true);
    expect(frameAllowed(h({ "content-security-policy": "frame-ancestors 'self' https://*.vercel.app" }), SITE)).toBe(true);
    expect(frameAllowed(h({ "content-security-policy": "frame-ancestors https:", "x-frame-options": "SAMEORIGIN" }), SITE)).toBe(true);
  });
  it("ignores CSP without frame-ancestors", () => {
    expect(frameAllowed(h({ "content-security-policy": "default-src 'self'" }), SITE)).toBe(true);
    expect(frameAllowed(h({ "content-security-policy": "default-src 'self'", "x-frame-options": "DENY" }), SITE)).toBe(false);
  });
});

describe("guideOpenUrls", () => {
  it("lists only https open-action links, without duplicates", () => {
    for (const c of liveCapabilities()) {
      const urls = guideOpenUrls(c);
      expect(new Set(urls).size).toBe(urls.length);
      for (const u of urls) expect(u.startsWith("https://")).toBe(true);
    }
  });
});
