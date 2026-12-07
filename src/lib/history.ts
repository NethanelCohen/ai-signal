/** "המשך מאיפה שעצרת" — local-only activity history (localStorage). Only site slugs/titles, never user content. */

export type HistoryKind = "guide" | "pick" | "step" | "opened";
export type HistoryItem = { slug: string; tool: string; kind: HistoryKind; title: string; href: string; at: number };

export const HISTORY_KEY = "ais:history:v1";
const MAX = 12;
const RANK: Record<HistoryKind, number> = { opened: 0, guide: 1, pick: 2, step: 3 };

export function isSafeHref(href: string) {
  return /^\/(topics|do|idea)\/[a-z0-9-]+(#[a-z0-9-]+)?$/.test(href);
}

/** One entry per tool: a newer event replaces it; within the same minute, the more specific context wins. */
export function addHistory(list: HistoryItem[], item: HistoryItem): HistoryItem[] {
  if (!isSafeHref(item.href)) return list;
  const prev = list.find((x) => x.slug === item.slug);
  const keepPrev = prev && item.at - prev.at < 60_000 && RANK[prev.kind] > RANK[item.kind];
  const next = keepPrev ? { ...prev, at: item.at } : item;
  return [next, ...list.filter((x) => x.slug !== item.slug)].slice(0, MAX);
}

export function parseHistory(raw: string | null): HistoryItem[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is HistoryItem =>
        x && typeof x.slug === "string" && typeof x.tool === "string" && typeof x.title === "string" && typeof x.href === "string" && typeof x.at === "number" && x.kind in RANK && isSafeHref(x.href),
    );
  } catch {
    return [];
  }
}

export function actionLabel(item: HistoryItem) {
  return item.kind === "guide" || item.kind === "opened" ? "פתח שוב" : "המשך";
}
