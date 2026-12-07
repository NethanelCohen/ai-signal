/**
 * Capabilities: practical AI abilities, uses and mechanisms people are talking about now
 * (not tools). Content-as-code in content/capabilities.json, validated here; a daily
 * research run adds new ones and retires stale ones. Client-safe (no DB).
 */
import { z } from "zod";
import raw from "../../content/capabilities.json";

export const CAP_CATEGORIES = {
  agents: "סוכנים",
  automation: "אוטומציה",
  build: "בנייה",
  create: "יצירה",
  voice: "קול ותרגום",
  meetings: "פגישות",
  dev: "פיתוח",
} as const;
export type CapCategory = keyof typeof CAP_CATEGORIES;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const https = z
  .string()
  .url()
  .refine((u) => u.startsWith("https://"), "must be https");
const line = (max: number) => z.string().trim().min(2).max(max);

const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("open"), url: https, label: line(40) }),
  z.object({ kind: z.literal("copy"), text: z.string().min(5).max(2000), label: line(40).optional() }),
]);

export const capabilitySchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]{3,60}$/),
    title: line(70),
    hook: line(160),
    category: z.enum(Object.keys(CAP_CATEGORIES) as [CapCategory, ...CapCategory[]]),
    added: isoDate, // when it entered AI Signal
    status: z.enum(["live", "retired"]).default("live"),
    why_now: line(220),
    where: z
      .array(
        z.object({
          name: line(50),
          url: https,
          access: z.enum(["free", "paid", "beta"]),
          note: line(80).optional(),
        }),
      )
      .min(1)
      .max(4),
    availability: line(200),
    uses: z.array(z.object({ title: line(60), example: line(260) })).min(2).max(4),
    benefits: z.array(line(110)).min(2).max(4),
    limits: z.array(line(140)).min(1).max(4),
    guide: z.object({
      time: line(20),
      basis: z.enum(["docs", "reported"]), // official docs vs. press reports
      steps: z
        .array(z.object({ title: line(80), detail: line(220).optional(), action: action.optional() }))
        .min(3)
        .max(7),
      done_when: line(160),
    }),
    sources: z.array(z.object({ title: line(120), url: https, checked: isoDate })).min(1).max(5),
    keywords: z.array(z.string().min(2)).min(1).max(12), // matched against news titles
  })
  .strict();

export type Capability = z.infer<typeof capabilitySchema>;

export function parseCapabilities(data: unknown): Capability[] {
  const list = z.array(capabilitySchema).parse(data);
  const seen = new Set<string>();
  for (const c of list) {
    if (seen.has(c.slug)) throw new Error(`duplicate capability slug: ${c.slug}`);
    seen.add(c.slug);
  }
  return list;
}

const ALL = parseCapabilities(raw);

/** Live capabilities, newest first. */
export function liveCapabilities(): Capability[] {
  return ALL.filter((c) => c.status === "live").sort((a, b) => b.added.localeCompare(a.added));
}
export function getCapability(slug: string): Capability | null {
  return ALL.find((c) => c.slug === slug && c.status === "live") ?? null;
}

// ---- board helpers (pure)
export type CapFilter = "all" | "new" | "free";
export const PAGE_SIZE = 10;
const DAY = 86_400_000;

export const daysSince = (date: string, now: number) => Math.max(0, Math.floor((now - Date.parse(`${date}T00:00:00Z`)) / DAY));
export const isFresh = (c: Pick<Capability, "added">, now: number) => daysSince(c.added, now) < 7;
export const hasFree = (c: Pick<Capability, "where">) => c.where.some((w) => w.access === "free");

export function filterCapabilities(list: Capability[], opts: { q?: string; filter?: CapFilter; category?: string }, now: number): Capability[] {
  const words = (opts.q ?? "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  return list.filter((c) => {
    if (opts.category && c.category !== opts.category) return false;
    if (opts.filter === "new" && !isFresh(c, now)) return false;
    if (opts.filter === "free" && !hasFree(c)) return false;
    if (!words.length) return true;
    const hay = [c.title, c.hook, ...c.where.map((w) => w.name), ...c.keywords, ...c.uses.map((u) => u.title)].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function agoLabel(date: string, now: number): string {
  const d = daysSince(date, now);
  if (d === 0) return "היום";
  if (d === 1) return "אתמול";
  if (d < 7) return `לפני ${d} ימים`;
  if (d < 14) return "לפני שבוע";
  return `לפני ${Math.floor(d / 7)} שבועות`;
}

/** Request time (call only after `await connection()`). */
export const nowMs = () => Date.now();
