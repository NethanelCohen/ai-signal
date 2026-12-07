import { isAllowedHost } from "./normalize";

export const MAX_FUTURE_SKEW_MS = 36 * 60 * 60 * 1000; // tolerate timezone mistakes in feeds
export const MIN_PUBLISHED_AT = new Date("2015-01-01T00:00:00Z");

export type Issue = { code: string; message: string; retryable: boolean };

export type UpdateCandidate = {
  title: string;
  url: string;
  publishedAt: Date;
  source: { approved: boolean; status: string; allowed_domains: string[] };
};

/** Deterministic pre-publication checks that do not need the network. */
export function validateUpdateFields(c: UpdateCandidate, now: Date): Issue[] {
  const issues: Issue[] = [];
  if (!c.source.approved) issues.push({ code: "source_not_approved", message: "המקור אינו ברשימה המאושרת", retryable: false });
  if (!c.title || c.title.trim().length < 3) issues.push({ code: "title_missing", message: "חסרה כותרת במקור", retryable: false });
  if (!c.url.startsWith("https://")) issues.push({ code: "insecure_url", message: "הקישור אינו https", retryable: false });
  if (!isAllowedHost(c.url, c.source.allowed_domains))
    issues.push({ code: "foreign_domain", message: "הקישור מוביל לדומיין שאינו שייך למקור המאושר", retryable: false });
  if (Number.isNaN(c.publishedAt.getTime())) {
    issues.push({ code: "bad_date", message: "תאריך פרסום לא תקין", retryable: false });
  } else {
    if (c.publishedAt.getTime() > now.getTime() + MAX_FUTURE_SKEW_MS)
      issues.push({ code: "future_date", message: "תאריך הפרסום במקור נמצא בעתיד", retryable: true });
    if (c.publishedAt < MIN_PUBLISHED_AT) issues.push({ code: "too_old", message: "תאריך פרסום ישן מדי", retryable: false });
  }
  return issues;
}

export function summarizeIssues(issues: Issue[]): string {
  return issues.map((i) => `${i.code}: ${i.message}`).join("; ");
}
