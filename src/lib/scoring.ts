import { SCORE_KEYS, type ScoreKey } from "./content-schema";

export type Weights = Record<ScoreKey, number>;
export type Scores = Record<ScoreKey, number>;

/** Weighted 0–100 score. Weights are normalised so they need not sum to exactly 1. */
export function totalScore(scores: Scores, weights: Weights): number {
  const sumW = SCORE_KEYS.reduce((s, k) => s + weights[k], 0);
  if (sumW <= 0) throw new Error("weights must sum to a positive number");
  const total = SCORE_KEYS.reduce((s, k) => s + scores[k] * weights[k], 0) / sumW;
  return Math.round(total * 10) / 10;
}

export type Trend = { direction: "up" | "down" | "same"; delta: number } | null;

/** Trend vs the previous evaluation, under the same (current) weights. null when no history. */
export function trend(current: number, previous: number | null | undefined): Trend {
  if (previous === null || previous === undefined) return null;
  const delta = Math.round((current - previous) * 10) / 10;
  return { direction: delta > 0 ? "up" : delta < 0 ? "down" : "same", delta };
}

export type RankInput = {
  topicId: string;
  current: Scores | null;
  previous: Scores | null;
};

export type RankRow = {
  topicId: string;
  rank: number | null;
  total: number | null;
  trend: Trend;
  rated: boolean;
};

/** Order tools for a task. Tools without a published evaluation are "not yet rated" and listed last. */
export function rank(inputs: RankInput[], weights: Weights): RankRow[] {
  const rated = inputs
    .filter((i) => i.current)
    .map((i) => {
      const total = totalScore(i.current!, weights);
      const prev = i.previous ? totalScore(i.previous, weights) : null;
      return { topicId: i.topicId, total, trend: trend(total, prev), rated: true as const };
    })
    .sort((a, b) => b.total - a.total || a.topicId.localeCompare(b.topicId));
  const rows: RankRow[] = rated.map((r, idx) => ({ ...r, rank: idx + 1 }));
  for (const i of inputs.filter((i) => !i.current)) {
    rows.push({ topicId: i.topicId, rank: null, total: null, trend: null, rated: false });
  }
  return rows;
}
