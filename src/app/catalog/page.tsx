import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, RequireDb } from "@/components/States";
import { getFacets, listTopics } from "@/lib/queries";
import { CATEGORY_LABEL, TOPIC_TYPE_LABEL, TOPIC_TYPES } from "@/lib/content-schema";

export const metadata: Metadata = { title: "קטלוג" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default function CatalogPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <h1>קטלוג</h1>
      <p className="lead">כלים, יכולות, סוכנים ושיטות עבודה — עם מדריך מעשי ודוגמה קיימת לכל אחד.</p>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען את הקטלוג…" />}>
          <Catalog searchParams={searchParams} />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function Catalog({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const filters = { q: one(sp.q), type: one(sp.type), category: one(sp.category), tag: one(sp.tag) };
  if (filters.type && !(TOPIC_TYPES as readonly string[]).includes(filters.type)) filters.type = undefined;
  const [topics, facets] = await Promise.all([listTopics(filters), getFacets()]);
  const active = Object.values(filters).some(Boolean);

  return (
    <>
      <form className="filters" role="search" action="/catalog" method="get" aria-label="חיפוש וסינון בקטלוג">
        <label className="field grow">
          <span>חיפוש לפי שם, משימה או תגית</span>
          <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder="למשל: סוכן קוד, MCP, מקומי" />
        </label>
        <label className="field">
          <span>סוג</span>
          <select name="type" defaultValue={filters.type ?? ""}>
            <option value="">הכול</option>
            {facets.types.map((t) => (
              <option key={t} value={t}>
                {TOPIC_TYPE_LABEL[t as keyof typeof TOPIC_TYPE_LABEL] ?? t}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>קטגוריה</span>
          <select name="category" defaultValue={filters.category ?? ""}>
            <option value="">הכול</option>
            {facets.categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c] ?? c}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>תגית</span>
          <select name="tag" defaultValue={filters.tag ?? ""}>
            <option value="">הכול</option>
            {facets.tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="field-actions">
          <button type="submit" className="btn">
            חיפוש
          </button>
          {active && (
            <Link href="/catalog" className="btn btn-ghost">
              ניקוי
            </Link>
          )}
        </div>
      </form>

      <p className="muted" role="status" aria-live="polite">
        {topics.length} תוצאות
      </p>

      {topics.length === 0 ? (
        <Empty title="לא נמצאו תוצאות.">
          <p className="muted">
            נסו מילת חיפוש אחרת או <Link href="/catalog">נקו את הסינון</Link>.
          </p>
        </Empty>
      ) : (
        <ul className="cards-grid">
          {topics.map((t) => (
            <li key={t.slug} className="card topic-card">
              <h2 className="card-title">
                <Link href={`/topics/${t.slug}`}>
                  <bdi>{t.name}</bdi>
                </Link>
              </h2>
              <p className="meta">
                <span className="chip">{TOPIC_TYPE_LABEL[t.type]}</span>
                <span className="chip chip-outline">{CATEGORY_LABEL[t.category] ?? t.category}</span>
              </p>
              <p>{t.goal}</p>
              <p className="tags">
                {t.tags.map((tag) => (
                  <Link key={tag} href={`/catalog?tag=${encodeURIComponent(tag)}`} className="tag">
                    #{tag}
                  </Link>
                ))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
