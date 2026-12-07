/** Free-text task matching for "מה אתה רוצה לעשות עכשיו?" — deterministic, no API cost. */

export type MatchableTask = { id: string; name: string; description: string; keywords: string[]; pick_names?: string[] };

const HEB_PREFIX = /^(ו|ה|ל|ב|כ|מ|ש)(?=[֐-׿]{3,})/;

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[֑-ׇ]/g, "") // niqqud / cantillation
    .replace(/[״׳"'`.,!?()[\]{}:;/\\|+*=<>~#@$%^&_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): string[] {
  return normalize(s)
    .split(" ")
    .filter((t) => t.length >= 2)
    .map((t) => t.replace(HEB_PREFIX, ""));
}

/** Score tasks for a query; returns matches sorted by score (only score > 0). */
export function matchTasks<T extends MatchableTask>(query: string, tasks: T[]): { task: T; score: number }[] {
  const q = normalize(query);
  if (!q) return [];
  const qt = tokens(query);
  const out: { task: T; score: number }[] = [];
  for (const task of tasks) {
    let score = 0;
    const name = normalize(task.name);
    const kws = task.keywords.map(normalize);
    const desc = normalize(task.description);
    const picks = (task.pick_names ?? []).map(normalize);
    if (name.includes(q)) score += 12;
    if (kws.some((k) => k === q)) score += 10;
    for (const t of qt) {
      if (name.split(" ").some((w) => w.replace(HEB_PREFIX, "").startsWith(t))) score += 4;
      if (kws.some((k) => k.split(" ").some((w) => w.replace(HEB_PREFIX, "").startsWith(t)) || k.includes(t))) score += 5;
      if (desc.includes(t)) score += 1;
      if (picks.some((p) => p.includes(t))) score += 2;
    }
    if (score > 0) out.push({ task, score });
  }
  return out.sort((a, b) => b.score - a.score || a.task.name.localeCompare(b.task.name));
}
