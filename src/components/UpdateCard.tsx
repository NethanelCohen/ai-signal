import Link from "next/link";
import type { UpdateRow } from "@/lib/queries";
import { CATEGORY_LABEL } from "@/lib/content-schema";
import { formatHeDate, formatHeDateTime } from "@/lib/week";

export function UpdateCard({ u }: { u: UpdateRow }) {
  const hasHe = Boolean(u.title_he);
  return (
    <article className="card update-card">
      <header>
        <h3 className="card-title">
          <a href={u.canonical_url} target="_blank" rel="noopener noreferrer" dir={hasHe ? "rtl" : "ltr"} lang={hasHe ? "he" : "en"}>
            {u.title_he ?? u.title_original}
          </a>
        </h3>
        <p className="meta">
          <span>{u.publisher}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={new Date(u.published_at).toISOString()} title={`נקלט באתר: ${formatHeDateTime(u.ingested_at)}`}>
            פורסם במקור: {formatHeDate(u.published_at)}
          </time>
          <span aria-hidden="true">·</span>
          <span className="chip">{CATEGORY_LABEL[u.category] ?? u.category}</span>
        </p>
      </header>
      {u.summary_he ? (
        <p>{u.summary_he}</p>
      ) : u.summary_original ? (
        <p dir="ltr" lang="en" className="original-summary">
          {u.summary_original.length > 320 ? `${u.summary_original.slice(0, 320)}…` : u.summary_original}
        </p>
      ) : null}
      <footer className="card-footer">
        {!hasHe && <span className="badge badge-muted">מקור באנגלית · סיכום בעברית ממתין</span>}
        {hasHe && <span className="badge badge-ok">סיכום בעברית אומת מול המקור</span>}
        {u.topic_slug && (
          <Link href={`/topics/${u.topic_slug}`} className="badge badge-link">
            מדריך: {u.topic_name}
          </Link>
        )}
      </footer>
    </article>
  );
}
