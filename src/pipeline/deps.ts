import { checkLink, type FetchLike, type LinkCheck } from "./http";
import { ClaudeEnricher, type Enricher } from "./enrich";

export type Logger = (level: "info" | "warn" | "error", message: string, ctx?: { sourceId?: string; ref?: string }) => void;

export type PipelineDeps = {
  fetch: FetchLike;
  now: () => Date;
  linkCheck: (url: string) => Promise<LinkCheck>;
  enricher: Enricher | null;
  limits: {
    maxEnrichPerRun: number;
    dailyTokenBudget: number;
    maxUpdateAttempts: number;
    maxEnrichAttempts: number;
    lockLeaseSeconds: number;
  };
  /** collect GitHub star counts for topics that declare a repo */
  collectSignals: boolean;
  githubToken?: string;
};

export function defaultDeps(): PipelineDeps {
  const fetchFn: FetchLike = (u, i) => fetch(u, i);
  const key = process.env.ANTHROPIC_API_KEY;
  const enabled = process.env.ENRICHMENT_ENABLED === "true"; // off by default: Claude API is billed separately
  return {
    fetch: fetchFn,
    now: () => new Date(),
    linkCheck: (u) => checkLink(fetchFn, u),
    enricher: key && enabled ? new ClaudeEnricher(key) : null,
    limits: {
      maxEnrichPerRun: Number(process.env.CLAUDE_MAX_CALLS_PER_RUN ?? 15),
      dailyTokenBudget: Number(process.env.CLAUDE_DAILY_TOKEN_BUDGET ?? 150_000),
      maxUpdateAttempts: 5,
      maxEnrichAttempts: 3,
      lockLeaseSeconds: 600,
    },
    collectSignals: process.env.COLLECT_SIGNALS !== "false",
    githubToken: process.env.GITHUB_TOKEN,
  };
}
