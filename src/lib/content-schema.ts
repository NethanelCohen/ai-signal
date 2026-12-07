import { z } from "zod";

export const TOPIC_TYPES = ["tool", "capability", "agent", "workflow"] as const;
export const TOPIC_TYPE_LABEL: Record<(typeof TOPIC_TYPES)[number], string> = {
  tool: "כלי",
  capability: "יכולת",
  agent: "סוכן",
  workflow: "שיטת עבודה",
};

export const CATEGORY_LABEL: Record<string, string> = {
  coding: "פיתוח תוכנה",
  "local-models": "מודלים מקומיים",
  integration: "אינטגרציה וחיבורים",
  automation: "אוטומציה",
  models: "מודלים ופלטפורמות",
  research: "מחקר וקוד פתוח",
  "dev-tools": "כלי פיתוח",
  productivity: "פרודוקטיביות ומסמכים",
};

const url = z.string().url().refine((u) => u.startsWith("https://"), "must be https");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const codeBlock = z.object({
  label: z.string().min(1),
  lang: z.enum(["bash", "powershell", "json", "yaml", "typescript", "python", "text", "prompt"]),
  content: z.string().min(1),
});

const datedFact = z.object({
  status: z.enum(["verified", "unverified"]),
  text: z.string().min(1),
  source_url: url.optional(),
  checked_at: isoDate.optional(),
});

export const CTA_KINDS = ["open", "setup", "copy"] as const;

export const topicContentSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    type: z.enum(TOPIC_TYPES),
    category: z.string().min(1),
    tags: z.array(z.string().min(1)).min(1),
    aliases: z.array(z.string().min(2)).default([]),
    name: z.string().min(1),
    repo: z
      .string()
      .regex(/^[\w.-]+\/[\w.-]+$/)
      .optional(),
    homepage: url,
    goal: z.string().min(10).max(220),
    audience: z.string().min(5),
    example_task: z.string().min(10),
    pros: z.array(z.string().min(3)).min(1),
    cons: z.array(z.string().min(3)).min(1),
    prerequisites: z.array(z.string().min(3)).min(1),
    setup: z
      .object({
        intro: z.string().optional(),
        code: z.array(codeBlock).default([]),
      })
      .optional(),
    steps: z
      .array(
        z.object({
          title: z.string().min(2),
          body: z.string().min(5),
          code: codeBlock.optional(),
        }),
      )
      .min(2),
    verification: z.object({
      how: z.string().min(10),
      expected: z.string().min(5),
      code: codeBlock.optional(),
    }),
    examples: z
      .array(
        z.object({
          title: z.string().min(2),
          url,
          kind: z.enum(["demo", "video", "repo", "docs", "run"]),
          basis: z.enum(["docs", "run"]),
          note: z.string().optional(),
          run_log: z.string().optional(),
        }),
      )
      .min(1),
    sources: z
      .array(
        z.object({
          title: z.string().min(2),
          url,
          publisher: z.string().min(2),
          accessed: isoDate,
        }),
      )
      .min(1),
    claims: z
      .array(
        z.object({
          text: z.string().min(5),
          evidence_url: url,
          evidence_quote: z.string().min(3),
        }),
      )
      .default([]),
    pricing: datedFact,
    availability: datedFact,
    /** what the user gets — shown at first glance on recommendations */
    outcome: z.string().min(10).max(200),
    /** what is needed to start: account, install, plan, permissions */
    start_needs: z.array(z.string().min(3)).min(1).max(5),
    time_to_start: z.string().min(2).max(40),
    /** One short line shown next to the main action: account / install / payment needed to start. */
    start_line: z.string().min(3).max(70),
    free_tier: datedFact.extend({ available: z.enum(["yes", "limited", "no"]) }),
    cta: z.object({ label: z.string().min(2).max(40), url, kind: z.enum(CTA_KINDS) }),
    quickstart: z.object({
      sample_input: z.string().min(5),
      steps: z.array(z.string().min(5)).min(2).max(6),
      expected_output: z.string().min(5),
      prompt: z.string().min(10).optional(),
      example: z.object({ title: z.string().min(2), url, basis: z.enum(["docs", "run"]) }),
    }),
    /** shown before any step that uploads personal or sensitive data to an external service */
    data_notice: z
      .object({
        sends: z.string().min(5),
        service: z.string().min(2),
        policy_url: url.optional(),
        verified: z.boolean(),
      })
      .optional(),
  })
  .superRefine((t, ctx) => {
    for (const [key, fact] of [
      ["pricing", t.pricing],
      ["availability", t.availability],
      ["free_tier", t.free_tier],
    ] as const) {
      if (fact.status === "verified" && (!fact.source_url || !fact.checked_at)) {
        ctx.addIssue({ code: "custom", path: [key], message: "verified facts need source_url and checked_at" });
      }
    }
    if (t.examples.some((e) => e.basis === "run" && !e.run_log)) {
      ctx.addIssue({ code: "custom", path: ["examples"], message: "run-verified examples need a run_log" });
    }
  });

export type TopicContent = z.infer<typeof topicContentSchema>;

export const sourceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  publisher: z.string(),
  url,
  homepage: url,
  kind: z.enum(["rss", "atom", "github_releases"]),
  category: z.string(),
  allowed_domains: z.array(z.string()).min(1),
  default_topic_slug: z.string().optional(),
  max_items_per_run: z.number().int().positive().default(30),
  approved: z.boolean().default(true),
  status: z.enum(["active", "paused"]).default("active"),
});
export type SourceConfig = z.infer<typeof sourceSchema>;

export const SCORE_KEYS = ["usefulness", "quality", "ease", "value", "maturity"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export const SCORE_LABEL: Record<ScoreKey, string> = {
  usefulness: "שימושיות למשימה",
  quality: "איכות התוצאה",
  ease: "קלות הטמעה",
  value: "תמורה לעלות",
  maturity: "בשלות ואמינות",
};

const score = z.number().int().min(0).max(100);
export const evaluationSchema = z.object({
  topic: z.string(),
  task: z.string(),
  evaluated_at: isoDate,
  method_version: z.string(),
  scores: z.object({ usefulness: score, quality: score, ease: score, value: score, maturity: score }),
  rationale: z.string().min(20),
  evidence: z.array(z.object({ title: z.string(), url })).min(1),
});
export type EvaluationInput = z.infer<typeof evaluationSchema>;

export const TASK_ICONS = ["doc", "meeting", "test", "code", "review", "chip", "plug", "spark"] as const;

export const taskSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(3),
  category: z.string(),
  description: z.string().min(10),
  icon: z.enum(TASK_ICONS),
  keywords: z.array(z.string().min(2)).min(1),
  featured: z.boolean().default(false),
  sort_order: z.number().int().default(100),
  picks: z
    .array(
      z.object({
        topic: z.string(),
        why: z.string().min(10).max(220),
        prompt: z.string().min(10).optional(),
      }),
    )
    .min(1)
    .max(5),
  /** End-to-end plan the site walks the user through. Steps never introduce new URLs: actions use the chosen tool. */
  plan: z
    .object({
      outcome: z.string().min(10).max(160),
      question: z
        .object({
          text: z.string().min(5).max(80),
          options: z
            .array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: z.string().min(2).max(60), route: z.string() }))
            .min(2)
            .max(4),
        })
        .optional(),
      steps: z
        .array(
          z.object({
            title: z.string().min(3).max(70),
            detail: z.string().min(5).max(220).optional(),
            action: z
              .discriminatedUnion("kind", [
                z.object({ kind: z.literal("tool") }),
                z.object({ kind: z.literal("guide") }),
                z.object({ kind: z.literal("copy"), text: z.string().min(10), label: z.string().max(30).optional() }),
              ])
              .optional(),
            only: z.array(z.string()).optional(),
          }),
        )
        .min(3)
        .max(8),
      done_when: z.string().min(10).max(220),
    })
    .superRefine((p, ctx) => {
      const ids = new Set(p.question?.options.map((o) => o.id) ?? []);
      p.steps.forEach((s, i) =>
        s.only?.forEach((o) => {
          if (!ids.has(o)) ctx.addIssue({ code: "custom", path: ["steps", i, "only"], message: `unknown option ${o}` });
        }),
      );
    })
    .optional(),
}).superRefine((t, ctx) => {
  const picks = new Set(t.picks.map((p) => p.topic));
  t.plan?.question?.options.forEach((o, i) => {
    if (!picks.has(o.route)) ctx.addIssue({ code: "custom", path: ["plan", "question", "options", i, "route"], message: `route ${o.route} is not one of the task's picks` });
  });
});
export type TaskInput = z.infer<typeof taskSchema>;
export type TaskPlan = NonNullable<TaskInput["plan"]>;
export type TaskPick = TaskInput["picks"][number];

export const scoringMethodSchema = z.object({
  version: z.string(),
  description: z.string(),
  weights: z.object({ usefulness: z.number(), quality: z.number(), ease: z.number(), value: z.number(), maturity: z.number() }),
  active: z.boolean(),
});
