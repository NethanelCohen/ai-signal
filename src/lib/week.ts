/**
 * Week definition: Sunday 00:00 to the next Sunday 00:00, Asia/Jerusalem.
 * Items are assigned to a week by their *source* publication time.
 */
export const SITE_TZ = "Asia/Jerusalem";

const dtf = new Intl.DateTimeFormat("en-CA", {
  timeZone: SITE_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Local (Asia/Jerusalem) calendar date parts for an instant. */
export function localDateParts(d: Date): { y: number; m: number; day: number; weekday: number } {
  const parts = Object.fromEntries(dtf.formatToParts(d).map((p) => [p.type, p.value]));
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAYS[parts.weekday as string],
  };
}

function iso(y: number, m: number, d: number): string {
  // normalise via UTC date arithmetic (pure calendar math, no tz)
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

/** The Sunday (YYYY-MM-DD, Jerusalem calendar) that starts the week containing `d`. */
export function weekStartOf(d: Date): string {
  const { y, m, day, weekday } = localDateParts(d);
  return iso(y, m, day - weekday);
}

/** Week start date string → the following week start. */
export function nextWeekStart(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  return iso(y, m, d + 7);
}

export function previousWeekStart(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  return iso(y, m, d - 7);
}

export function currentWeekStart(now: Date = new Date()): string {
  return weekStartOf(now);
}

export function isValidWeekStart(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDay() === 0;
}

const heDate = new Intl.DateTimeFormat("he-IL", { timeZone: SITE_TZ, day: "numeric", month: "long", year: "numeric" });
const heDateTime = new Intl.DateTimeFormat("he-IL", {
  timeZone: SITE_TZ,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatHeDate(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d;
  return heDate.format(dt);
}

export function formatHeDateTime(d: Date | string): string {
  return heDateTime.format(typeof d === "string" ? new Date(d) : d);
}

/** Human label for a week, e.g. "6–12 בדצמבר 2026". */
export function formatWeekLabel(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, 12));
  const end = new Date(Date.UTC(y, m - 1, d + 6, 12));
  return `${heDate.format(start)} – ${heDate.format(end)}`;
}
