import { describe, expect, it } from "vitest";
import raw from "../content/capabilities.json";
import { PAGE_SIZE, agoLabel, capabilitySchema, filterCapabilities, isFresh, liveCapabilities, parseCapabilities } from "@/lib/capabilities";

const now = Date.parse("2026-12-07T10:00:00Z");

describe("capabilities content", () => {
  it("every capability in content/capabilities.json is valid", () => {
    expect(() => parseCapabilities(raw)).not.toThrow();
    expect(liveCapabilities().length).toBeGreaterThanOrEqual(PAGE_SIZE);
  });
  it("rejects duplicates, http links and unknown fields", () => {
    const one = (raw as unknown[])[0] as Record<string, unknown>;
    expect(() => parseCapabilities([one, one])).toThrow(/duplicate/);
    expect(capabilitySchema.safeParse({ ...one, sources: [{ title: "x y", url: "http://a.b", checked: "2026-12-07" }] }).success).toBe(false);
    expect(capabilitySchema.safeParse({ ...one, extra: 1 }).success).toBe(false);
  });
  it("capabilities are not plain tools: each has uses, a guided try and a source", () => {
    for (const c of liveCapabilities()) {
      expect(c.uses.length).toBeGreaterThanOrEqual(2);
      expect(c.guide.steps.some((s) => s.action)).toBe(true);
      expect(c.sources.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("board helpers", () => {
  const list = liveCapabilities();
  it("filters by text, category and free", () => {
    expect(filterCapabilities(list, { q: "zapier" }, now).map((c) => c.slug)).toEqual(["automation-from-description"]);
    expect(filterCapabilities(list, { category: "dev" }, now).every((c) => c.category === "dev")).toBe(true);
    expect(filterCapabilities(list, { filter: "free" }, now).every((c) => c.where.some((w) => w.access === "free"))).toBe(true);
  });
  it("freshness and labels", () => {
    expect(isFresh({ added: "2026-12-07" }, now)).toBe(true);
    expect(isFresh({ added: "2026-11-20" }, now)).toBe(false);
    expect(agoLabel("2026-12-07", now)).toBe("היום");
    expect(agoLabel("2026-12-06", now)).toBe("אתמול");
    expect(agoLabel("2026-12-03", now)).toBe("לפני 4 ימים");
  });
});
