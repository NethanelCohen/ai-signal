/** Browser-only helpers: local activity history and the anonymous "tool opened" beacon. */
import { HISTORY_KEY, addHistory, parseHistory, type HistoryItem } from "./history";

const EVENT = "ais:history";
let cache: { raw: string | null; list: HistoryItem[] } = { raw: null, list: [] };

function safeGet(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage disabled: history simply isn't kept */
  }
}

export function readHistory(): HistoryItem[] {
  const raw = safeGet(HISTORY_KEY);
  if (raw !== cache.raw) cache = { raw, list: parseHistory(raw) };
  return cache.list;
}

export function subscribeHistory(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === HISTORY_KEY && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function recordActivity(item: Omit<HistoryItem, "at">) {
  const next = addHistory(readHistory(), { ...item, at: Date.now() });
  safeSet(HISTORY_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}

export function clearHistory() {
  safeSet(HISTORY_KEY, null);
  for (let i = window.localStorage.length - 1; i >= 0; i--) {
    const k = window.localStorage.key(i);
    if (k?.startsWith("ais:steps:") || k?.startsWith("ais:plan:")) safeSet(k, null);
  }
  window.dispatchEvent(new Event(EVENT));
}

// ---- quickstart step progress (per tool, local only)
export function readSteps(slug: string): number[] {
  try {
    const v = JSON.parse(safeGet(`ais:steps:${slug}`) ?? "[]");
    return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}
export function writeSteps(slug: string, done: number[]) {
  safeSet(`ais:steps:${slug}`, JSON.stringify([...new Set(done)].sort((a, b) => a - b)));
}

// ---- anonymous open measurement
function visitorId() {
  let id = safeGet("ais:vid");
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = crypto.randomUUID();
    safeSet("ais:vid", id);
  }
  return id;
}

/** Counts at most one open per tool per browser per day; repeated clicks and refreshes are ignored. */
export function trackOpen(slug: string) {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  const key = `ais:opened:${slug}`;
  if (safeGet(key) === day) return;
  safeSet(key, day);
  const body = JSON.stringify({ slug, vid: visitorId() });
  try {
    if (!navigator.sendBeacon?.("/api/open", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/open", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    /* measurement is best-effort */
  }
}
