import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UpdateCard } from "@/components/UpdateCard";
import { Empty, Loading, RequireDb } from "@/components/States";
import { getAttentionSignals, getRankings, getSiteStatus, getWeekUpdates, listTopics } from "@/lib/queries";
import { currentWeekStart, formatHeDateTime, formatWeekLabel } from "@/lib/week";
import { TOPIC_TYPE_LABEL } from "@/lib/content-schema";

export const metadata: Metadata = { title: "חדש השבוע" };

export default function ThisWeekPage() {
  return (
    <>
      <section className="page-head">
        <h1>מה חדש השבוע ב־AI</h1>
        <p className="lead">עדכונים ממקורות רשמיים, המלצות לפי משימה ומדריכים מעשיים מאומתים — בעברית.</p>
      </section>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען את עדכוני השבוע…" />}>
          <ThisWeek />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function ThisWeek() {
  const week = currentWeekStart();
  const [updates, status, rankings, topics, signals] = await Promise.all([
    getWeekUpdates(week),
    getSiteStatus(),
    getRankings(),
    listTopics(),
    getAttentionSignals(),
  ]);
  const linkedTopics = new Set(updates.map((u) => u.topic_slug).filter(Boolean));
  const recommendations = rankings.tasks
    .map((t) => ({ task: t, top: t.tools.find((x) => x.rated) }))
    .filter((r) => r.top);

  return (
    <>
      <div className="week-bar">
        <h2 className="week-label">
          שבוע {formatWeekLabel(week)}
        </h2>
        <p className="muted">
          בדיקת המקורות האחרונה:{" "}
          {status?.last_source_check_at ? (
            <time dateTime={new Date(status.last_source_check_at).toISOString()}>{formatHeDateTime(status.last_source_check_at)}</time>
          ) : (
            "טרם בוצעה"
          )}
        </p>
      </div>

      <div className="grid-2">
        <section aria-labelledby="updates-h">
          <h2 id="updates-h">עדכונים ({updates.length})</h2>
          {updates.length === 0 ? (
            <Empty title="עדיין לא פורסמו עדכונים השבוע.">
              <p className="muted">
                המערכת בודקת את המקורות מדי יום. אפשר לעיין ב<Link href="/archive">ארכיון</Link> בעדכונים משבועות קודמים.
              </p>
            </Empty>
          ) : (
            <div className="stack">
              {updates.map((u) => (
                <UpdateCard key={u.id} u={u} />
              ))}
            </div>
          )}
        </section>

        <aside className="stack" aria-label="המלצות ומדריכים">
          <section className="card" aria-labelledby="rec-h">
            <h2 id="rec-h">המלצות לפי משימה</h2>
            {recommendations.length === 0 ? (
              <p className="muted">עדיין אין הערכות שפורסמו.</p>
            ) : (
              <ul className="plain-list">
                {recommendations.map(({ task, top }) => (
                  <li key={task.id}>
                    <span className="muted small">{task.name}</span>
                    <br />
                    <Link href={`/topics/${top!.slug}`}>
                      <bdi>{top!.name}</bdi>
                    </Link>{" "}
                    <span className="score-pill">{top!.total}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/rankings" className="more-link">
              לדירוג המלא ←
            </Link>
          </section>

          <section className="card" aria-labelledby="guides-h">
            <h2 id="guides-h">מדריכים זמינים</h2>
            <ul className="plain-list">
              {[...topics]
                .sort((a, b) => Number(linkedTopics.has(b.slug)) - Number(linkedTopics.has(a.slug)))
                .map((t) => (
                  <li key={t.slug}>
                    <Link href={`/topics/${t.slug}`}>
                      <bdi>{t.name}</bdi>
                    </Link>{" "}
                    <span className="chip">{TOPIC_TYPE_LABEL[t.type]}</span>
                    {linkedTopics.has(t.slug) && <span className="badge badge-ok">עודכן השבוע</span>}
                  </li>
                ))}
            </ul>
          </section>

          <section className="card" aria-labelledby="attention-h">
            <h2 id="attention-h">מקבלים תשומת לב</h2>
            {signals.length === 0 ? (
              <p className="muted small">
                יוצג כשיהיו לפחות שתי מדידות מתוארכות (כוכבי GitHub בהפרש של שבוע לפחות). הנתון נפרד מציון ההמלצה.
              </p>
            ) : (
              <ul className="plain-list">
                {signals.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/topics/${s.slug}`}>
                      <bdi>{s.name}</bdi>
                    </Link>{" "}
                    <span className="small" dir="ltr">
                      +{s.delta.toLocaleString("he-IL")} ★
                    </span>
                    <br />
                    <span className="muted small">
                      כוכבי GitHub בין {s.previous_on} ל־{s.latest_on} (
                      <a href={s.source_url} target="_blank" rel="noopener noreferrer">
                        מקור
                      </a>
                      )
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
