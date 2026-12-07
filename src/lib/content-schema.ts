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
  })
  .superRefine((t, ctx) => {
    for (const [key, fact] of [
      ["pricing", t.pricing],
      ["availability", t.availability],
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

export const taskSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  candidates: z.array(z.string()).default([]),
});

export const scoringMethodSchema = z.object({
  version: z.string(),
  description: z.string(),
  weights: z.object({ usefulness: z.number(), quality: z.number(), ease: z.number(), value: z.number(), maturity: z.number() }),
  active: z.boolean(),
});
