import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, RequireDb } from "@/components/States";
import { UpdateCard } from "@/components/UpdateCard";
import { getArchiveWeeks, getUpdateCategories, getWeekUpdates } from "@/lib/queries";
import { CATEGORY_LABEL } from "@/lib/content-schema";
import { currentWeekStart, formatWeekLabel, isValidWeekStart } from "@/lib/week";

export const metadata: Metadata = { title: "ארכיון" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default function ArchivePage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <h1>ארכיון</h1>
      <p className="lead">כל העדכונים שפורסמו מיום ההשקה, לפי שבוע (ראשון עד שבת, שעון ישראל) ולפי קטגוריה.</p>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען ארכיון…" />}>
          <Archive searchParams={searchParams} />
        </Suspense>
      </RequireDb>
    </>
  );
}

function href(week?: string, category?: string) {
  const p = new URLSearchParams();
  if (week) p.set("week", week);
  if (category) p.set("category", category);
  const s = p.toString();
  return s ? `/archive?${s}` : "/archive";
}

async function Archive({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const category = one(sp.category);
  const weekParam = one(sp.week);
  const [weeks, categories] = await Promise.all([getArchiveWeeks(category), getUpdateCategories()]);
  const week = weekParam && isValidWeekStart(weekParam) ? weekParam : weeks[0]?.week_start;
  const thisWeek = currentWeekStart();

  return (
    <div className="grid-2 archive-grid">
      <aside className="stack" aria-label="עיון בארכיון">
        <section className="card">
          <h2>קטגוריה</h2>
          <ul className="plain-list">
            <li>
              <Link href={href(week)} aria-current={!category ? "true" : undefined}>
                הכול
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c}>
                <Link href={href(week, c)} aria-current={category === c ? "true" : undefined}>
                  {CATEGORY_LABEL[c] ?? c}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2>שבועות</h2>
          {weeks.length === 0 ? (
            <p className="muted">אין עדיין עדכונים בארכיון.</p>
          ) : (
            <ul className="plain-list">
              {weeks.map((w) => (
                <li key={w.week_start}>
                  <Link href={href(w.week_start, category)} aria-current={week === w.week_start ? "true" : undefined}>
                    {formatWeekLabel(w.week_start)}
                  </Link>{" "}
                  <span className="muted small">({w.count})</span>
                  {w.week_start === thisWeek && <span className="badge badge-ok">השבוע</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
      <section aria-live="polite">
        {week ? (
          <WeekList week={week} category={category} />
        ) : (
          <Empty title="אין עדיין עדכונים בארכיון.">
            <p className="muted">העדכון הראשון יופיע כאן אחרי הריצה היומית הראשונה שתפרסם פריט.</p>
          </Empty>
        )}
      </section>
    </div>
  );
}

async function WeekList({ week, category }: { week: string; category?: string }) {
  const updates = await getWeekUpdates(week, category);
  return (
    <>
      <h2>
        {formatWeekLabel(week)}
        {category ? ` · ${CATEGORY_LABEL[category] ?? category}` : ""}
      </h2>
      {updates.length === 0 ? (
        <Empty title="אין עדכונים שפורסמו בשבוע ובקטגוריה האלה." />
      ) : (
        <div className="stack">
          {updates.map((u) => (
            <UpdateCard key={u.id} u={u} />
          ))}
        </div>
      )}
    </>
  );
}
