import { describe, expect, it } from "vitest";
import { NO_TOOL, extractJson, parseGeneratedPlan, planJsonSchema, systemPrompt, toRunnable } from "../src/lib/ai-plan";
import { planSteps } from "../src/lib/tools";
import { isSafeHref } from "../src/lib/history";

const slugs = ["claude", "notebooklm"];
const good = {
  title: "סיכום הקלטות",
  outcome: "סיכום מסודר לכל שיעור עם שאלות חזרה",
  tool: "notebooklm",
  why: "מקבל הרבה מקורות ועונה עליהם",
  steps: [
    { title: "פתחו מחברת", detail: "", action: "open", tool: null, copy_text: null },
    { title: "העתיקו פרומפט", detail: "הדביקו בצ'אט", action: "copy", tool: null, copy_text: "סכם את השיעור" },
    { title: "עברו להתחלה המהירה", detail: "", action: "guide", tool: "claude", copy_text: null },
    { title: "בדקו", detail: "", action: "copy", tool: null, copy_text: null },
  ],
  done_when: "יש סיכום לכל הקלטה",
  alternatives: [{ slug: "claude", why: "לשיעורים ארוכים" }],
  caution: "ההקלטות נשלחות ל־Google",
};

type Obj = { type?: string; properties?: Record<string, Obj>; required?: string[]; additionalProperties?: boolean; items?: Obj; anyOf?: Obj[] };
function walk(s: Obj, out: Obj[] = []): Obj[] {
  if (s.type === "object") out.push(s);
  Object.values(s.properties ?? {}).forEach((p) => walk(p, out));
  if (s.items) walk(s.items, out);
  s.anyOf?.forEach((a) => walk(a, out));
  return out;
}

describe("personal plan (BYO key)", () => {
  it("schema is strict-compatible: every object closed and all fields required", () => {
    const objs = walk(planJsonSchema(slugs) as unknown as Obj);
    expect(objs.length).toBe(3);
    for (const o of objs) {
      expect(o.additionalProperties).toBe(false);
      expect([...(o.required ?? [])].sort()).toEqual(Object.keys(o.properties ?? {}).sort());
    }
    expect(JSON.stringify(planJsonSchema(slugs))).toContain(`"${NO_TOOL}"`);
  });

  it("prompt lists the catalog by slug", () => {
    const p = systemPrompt([{ slug: "claude", name: "Claude", goal: "g", start_line: "s", category: "c", free: "limited" } as never]);
    expect(p).toContain("- claude | Claude");
  });

  it("accepts a valid plan and rejects tools outside the catalog", () => {
    expect(parseGeneratedPlan(good, slugs).success).toBe(true);
    expect(parseGeneratedPlan({ ...good, tool: "evil-tool" }, slugs).success).toBe(false);
    expect(parseGeneratedPlan({ ...good, alternatives: [{ slug: "x", why: "y" }] }, slugs).success).toBe(false);
    expect(parseGeneratedPlan({ ...good, steps: good.steps.slice(0, 1) }, slugs).success).toBe(false);
  });

  it("converts to the PlanRunner shape with per-step tools", () => {
    const g = parseGeneratedPlan(good, slugs).data!;
    const t = toRunnable("idea-abc123", g);
    expect(t.picks.map((p) => p.slug)).toEqual(["notebooklm", "claude"]);
    const steps = planSteps(t.plan, null);
    expect(steps[0].action).toEqual({ kind: "tool", slug: "notebooklm" });
    expect(steps[1].action).toEqual({ kind: "copy", text: "סכם את השיעור" });
    expect(steps[2].action).toEqual({ kind: "guide", slug: "claude" });
    expect(steps[3].action).toBeUndefined(); // copy without text -> no button
  });

  it("plan without a tool keeps only copy actions", () => {
    const g = parseGeneratedPlan({ ...good, tool: NO_TOOL, alternatives: [] }, slugs).data!;
    const t = toRunnable("idea-x", g);
    expect(t.picks).toEqual([]);
    expect(planSteps(t.plan, null)[0].action).toBeUndefined();
  });

  it("extracts JSON from a wrapped reply", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no")).toThrow();
  });

  it("history accepts personal plan links only in the safe shape", () => {
    expect(isSafeHref("/idea/abc123#step-2")).toBe(true);
    expect(isSafeHref("/idea/../x")).toBe(false);
  });
});
