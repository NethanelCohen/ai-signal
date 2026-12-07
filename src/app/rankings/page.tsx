import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, RequireDb } from "@/components/States";
import { LiveRefresh } from "@/components/LiveRefresh";
import { getRankings } from "@/lib/queries";
import { SCORE_KEYS, SCORE_LABEL } from "@/lib/content-schema";
import { formatHeDate } from "@/lib/week";

export const metadata: Metadata = { title: "דירוג כלים לפי משימה" };

export default function RankingsPage() {
  return (
    <>
      <h1>דירוג כלים לפי משימה</h1>
      <p className="lead">ציון 0–100 לכל כלי בהקשר של משימה מסוימת, עם נימוק, ראיות ותאריך הערכה.</p>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען דירוג…" />}>
          <Rankings />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function Rankings() {
  const { method, tasks, version } = await getRankings();
  return (
    <>
      <LiveRefresh version={version} />
      <details className="card method">
        <summary>
          שיטת הניקוד (גרסה <span dir="ltr">{method.version}</span>)
        </summary>
        <p>{method.description}</p>
        <ul>
          {SCORE_KEYS.map((k) => (
            <li key={k}>
              {SCORE_LABEL[k]}: {Math.round(method.weights[k] * 100)}%
            </li>
          ))}
        </ul>
        <p className="muted small">מגמה מוצגת רק כשיש הערכה קודמת לאותו כלי ולאותה משימה. כלי בלי הערכה מסומן ״טרם דורג״.</p>
      </details>

      <nav aria-label="משימות" className="task-nav">
        {tasks.map((t) => (
          <a key={t.id} href={`#task-${t.id}`} className="tag">
            {t.name}
          </a>
        ))}
      </nav>

      {tasks.map((task) => (
        <section key={task.id} id={`task-${task.id}`} className="card ranking" aria-labelledby={`h-${task.id}`}>
          <h2 id={`h-${task.id}`}>{task.name}</h2>
          <p className="muted">{task.description}</p>
          <ol className="rank-list">
            {task.tools.map((tool) => (
              <li key={tool.slug} className={tool.rated ? "rank-row" : "rank-row unrated"}>
                <div className="rank-head">
                  <span className="rank-num" aria-label={tool.rank ? `מקום ${tool.rank}` : "ללא מקום"}>
                    {tool.rank ?? "—"}
                  </span>
                  <Link href={`/topics/${tool.slug}`} className="rank-name">
                    <bdi>{tool.name}</bdi>
                  </Link>
                  {tool.rated ? (
                    <span className="score-pill" aria-label={`ציון ${tool.total} מתוך 100`}>
                      {tool.total}
                    </span>
                  ) : (
                    <span className="badge badge-muted">טרם דורג</span>
                  )}
                  {tool.trend && (
                    <span className={`trend trend-${tool.trend.direction}`}>
                      {tool.trend.direction === "up" ? "▲" : tool.trend.direction === "down" ? "▼" : "="}{" "}
                      <span dir="ltr">{tool.trend.delta > 0 ? `+${tool.trend.delta}` : tool.trend.delta}</span>
                      <span className="sr-only"> לעומת ההערכה הקודמת</span>
                    </span>
                  )}
                </div>
                {tool.rated && tool.scores && (
                  <details>
                    <summary>נימוק, ציוני רכיבים וראיות</summary>
                    <p>{tool.rationale}</p>
                    <dl className="score-grid">
                      {SCORE_KEYS.map((k) => (
                        <div key={k}>
                          <dt>{SCORE_LABEL[k]}</dt>
                          <dd>
                            <meter min={0} max={100} value={tool.scores![k]} aria-label={SCORE_LABEL[k]} /> {tool.scores![k]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <p className="small">
                      ראיות:{" "}
                      {tool.evidence.map((e, i) => (
                        <span key={e.url}>
                          {i > 0 && ", "}
                          <a href={e.url} target="_blank" rel="noopener noreferrer" dir="ltr">
                            {e.title}
                          </a>
                        </span>
                      ))}
                    </p>
                    <p className="muted small">
                      הוערך {tool.evaluated_at ? formatHeDate(tool.evaluated_at) : ""} · שיטה <span dir="ltr">{tool.method_version}</span>
                    </p>
                  </details>
                )}
                {!tool.rated && <p className="muted small">אין עדיין די ראיות מתוארכות להערכה.</p>}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
