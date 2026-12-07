import Link from "next/link";
import { Suspense } from "react";
import { TaskFinder } from "@/components/TaskFinder";
import { Icon } from "@/components/Icon";
import { Loading, RequireDb } from "@/components/States";
import { getTasks, getWeekUpdates } from "@/lib/queries";
import { currentWeekStart, formatHeDate } from "@/lib/week";

export default function HomePage() {
  return (
    <>
      <section className="hero" aria-labelledby="hero-h">
        <div className="hero-signal" aria-hidden="true" />
        <p className="eyebrow">
          <span className="pulse" aria-hidden="true" /> AI Signal · מתעדכן מדי יום ממקורות רשמיים
        </p>
        <h1 id="hero-h">מה אתה רוצה לעשות עכשיו?</h1>
        <p className="lead">כתבו משימה או בחרו צורך נפוץ. תקבלו כלי מתאים, מה צריך כדי להתחיל, אם יש מסלול חינמי — ופעולה ישירה לשלב הבא.</p>
        <RequireDb>
          <Suspense fallback={<Loading label="טוען משימות…" />}>
            <Finder />
          </Suspense>
        </RequireDb>
      </section>

      <RequireDb>
        <Suspense fallback={<Loading label="טוען את חדש השבוע…" />}>
          <WeekTeaser />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function Finder() {
  const tasks = await getTasks();
  return (
    <>
      <TaskFinder tasks={tasks} />
      <nav aria-label="כל המשימות" className="all-tasks">
        <h2 className="sr-only">כל המשימות</h2>
        <ul className="task-grid">
          {tasks.map((t, i) => (
            <li key={t.id} style={{ animationDelay: `${i * 50}ms` }}>
              <Link href={`/do/${t.id}`} className="task-tile">
                <span className="task-icon">
                  <Icon name={t.icon} />
                </span>
                <span className="task-tile-text">
                  <strong>{t.name}</strong>
                  <span className="muted small">{t.description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

async function WeekTeaser() {
  const updates = (await getWeekUpdates(currentWeekStart())).slice(0, 4);
  return (
    <section className="teaser" aria-labelledby="teaser-h">
      <div className="section-head">
        <h2 id="teaser-h">חדש השבוע</h2>
        <Link href="/week" className="more-link">
          כל העדכונים ←
        </Link>
      </div>
      {updates.length === 0 ? (
        <p className="muted">
          עדיין לא פורסמו עדכונים השבוע. <Link href="/archive">לארכיון</Link>
        </p>
      ) : (
        <ul className="teaser-list">
          {updates.map((u) => (
            <li key={u.id}>
              <a href={u.canonical_url} target="_blank" rel="noopener noreferrer" dir={u.title_he ? "rtl" : "ltr"} lang={u.title_he ? "he" : "en"}>
                {u.title_he ?? u.title_original}
              </a>
              <span className="muted small">
                {" "}
                · {u.publisher} · {formatHeDate(u.published_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
