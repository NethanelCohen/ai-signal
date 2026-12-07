import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { Mark } from "@/components/Mark";
import { HashFocus } from "@/components/HashFocus";
import { QuickstartSteps } from "@/components/QuickstartSteps";
import { ToolAction } from "@/components/ToolAction";
import { Icon } from "@/components/Icon";
import { UpdateCard } from "@/components/UpdateCard";
import { Loading, RequireDb } from "@/components/States";
import { getTopic } from "@/lib/queries";
import { primaryAction } from "@/lib/tools";
import { formatHeDate, formatHeDateTime } from "@/lib/week";

export default function TopicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <RequireDb>
      <Suspense fallback={<Loading label="טוען את המדריך…" />}>
        <Topic params={params} />
      </Suspense>
    </RequireDb>
  );
}

function Fact({
  label,
  fact,
}: {
  label: string;
  fact: {
    status: string;
    text: string;
    source_url?: string;
    checked_at?: string;
  };
}) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>
        {fact.text}{" "}
        {fact.status === "verified" && fact.source_url ? (
          <span className="badge badge-ok">
            לפי{" "}
            <a href={fact.source_url} target="_blank" rel="noopener noreferrer">
              מקור
            </a>
            , נבדק {fact.checked_at ? formatHeDate(fact.checked_at) : ""}
          </span>
        ) : (
          <span className="badge badge-warn">טרם אומת</span>
        )}
      </dd>
    </div>
  );
}

async function Topic({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) notFound();
  const t = await getTopic(slug);
  if (!t) notFound();
  const c = t.content;
  const action = primaryAction({
    slug: t.slug,
    cta: c.cta,
    prompt: c.quickstart.prompt ?? null,
  });
  const startLine = c.start_line ?? c.start_needs[0];

  return (
    <article className="topic">
      <HashFocus />
      <nav aria-label="פירורי לחם" className="crumbs">
        <Link href="/">דאשבורד</Link> <span aria-hidden="true">/</span>{" "}
        <bdi>{c.name}</bdi>
      </nav>
      <header className="topic-header">
        <Mark tool={{ name: c.name, category: c.category }} size="sm" />
        <h1>
          <bdi>{c.name}</bdi>
        </h1>
        <p className="lead">{c.goal}</p>
      </header>

      <section id="quickstart" className="quickstart" aria-labelledby="qs-h">
        <div className="qs-head">
          <h2 id="qs-h">
            <Icon name="play" /> התחלה מהירה
          </h2>
          <span className="muted small">{c.time_to_start}</span>
        </div>

        {c.data_notice && (
          <p className="data-notice" role="note">
            <Icon name="shield" size={18} />{" "}
            <strong>
              נשלח אל <bdi>{c.data_notice.service}</bdi>:
            </strong>{" "}
            {c.data_notice.sends}.{" "}
            {c.data_notice.policy_url ? (
              <a
                href={c.data_notice.policy_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                מדיניות הנתונים
              </a>
            ) : (
              "מדיניות הנתונים טרם אומתה. אל תעלו מידע רגיש לפני שבדקתם."
            )}
          </p>
        )}
        {action.kind !== "quickstart" && (
          <div className="qs-action">
            <ToolAction
              tool={{
                slug: t.slug,
                name: c.name,
                cta: c.cta,
                prompt: c.quickstart.prompt ?? null,
              }}
            />
            <span className="tool-needs">{startLine}</span>
          </div>
        )}
        {action.kind === "quickstart" && (
          <p className="tool-needs">{startLine}</p>
        )}

        <div className="qs-grid">
          <div className="qs-col">
            <h3>קלט לדוגמה</h3>
            <p className="qs-sample">{c.quickstart.sample_input}</p>
          </div>
          <div className="qs-col">
            <h3>שלבים</h3>
            <QuickstartSteps
              slug={t.slug}
              tool={c.name}
              steps={c.quickstart.steps}
            />
          </div>
          <div className="qs-col">
            <h3>תוצאה צפויה</h3>
            <p className="qs-expected">{c.quickstart.expected_output}</p>
            <h3>דוגמה</h3>
            <p>
              <a
                href={c.quickstart.example.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {c.quickstart.example.title}
              </a>{" "}
              <span
                className={
                  c.quickstart.example.basis === "run"
                    ? "badge badge-ok"
                    : "badge badge-muted"
                }
              >
                {c.quickstart.example.basis === "run"
                  ? "אומתה בהרצה"
                  : "לפי התיעוד"}
              </span>
            </p>
          </div>
        </div>
        {c.quickstart.prompt &&
          (action.kind === "copy" ? (
            <pre className="prompt-plain" dir="auto">
              {c.quickstart.prompt}
            </pre>
          ) : (
            <CodeBlock
              label="פרומפט"
              lang="prompt"
              content={c.quickstart.prompt}
            />
          ))}
        {c.setup && c.setup.code.length > 0 && action.kind === "quickstart" && (
          <div className="stack">
            {c.setup.intro && <p>{c.setup.intro}</p>}
            {c.setup.code.map((b) => (
              <CodeBlock key={b.label} {...b} />
            ))}
          </div>
        )}
        <p className="small">
          <a href={c.cta.url} target="_blank" rel="noopener noreferrer">
            {c.cta.kind === "setup" ? "מדריך ההתקנה הרשמי" : "האתר הרשמי"}{" "}
            <span className="sr-only">(נפתח בלשונית חדשה)</span>
          </a>
        </p>
      </section>

      {t.updates.length > 0 && (
        <section aria-labelledby="upd-h">
          <h2 id="upd-h">מה חדש</h2>
          <div className="stack">
            {t.updates.slice(0, 3).map((u) => (
              <UpdateCard key={u.id} u={u} />
            ))}
          </div>
        </section>
      )}

      <details className="topic-more">
        <summary>
          <h2>כל הפרטים</h2>
          <span className="muted small">
            דרישות, מחיר, מגבלות, דוגמאות ומקורות
          </span>
        </summary>

        <div className="grid-2 topic-grid">
          <div className="stack">
            <section aria-labelledby="who-h" className="card">
              <h2 id="who-h">למי זה מתאים</h2>
              <p>{c.audience}</p>
              <h3>משימת עבודה לדוגמה</h3>
              <p>{c.example_task}</p>
            </section>

            <section aria-labelledby="pc-h" className="card">
              <h2 id="pc-h">יתרונות ומגבלות</h2>
              <div className="two-col">
                <div>
                  <h3>יתרונות</h3>
                  <ul>
                    {c.pros.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>מגבלות</h3>
                  <ul>
                    {c.cons.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section aria-labelledby="pre-h" className="card">
              <h2 id="pre-h">דרישות מוקדמות</h2>
              <ul>
                {c.prerequisites.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>

            {c.setup &&
              action.kind !== "quickstart" &&
              (c.setup.code.length > 0 || c.setup.intro) && (
                <section aria-labelledby="setup-h" className="card">
                  <h2 id="setup-h">התקנה והגדרות</h2>
                  {c.setup.intro && <p>{c.setup.intro}</p>}
                  {c.setup.code.map((b) => (
                    <CodeBlock key={b.label} {...b} />
                  ))}
                </section>
              )}

            <section aria-labelledby="steps-h" className="card">
              <h2 id="steps-h">שלב אחר שלב</h2>
              <ol className="steps">
                {c.steps.map((s) => (
                  <li key={s.title}>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                    {s.code && <CodeBlock {...s.code} />}
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="verify-h" className="card card-accent">
              <h2 id="verify-h">איך יודעים שזה עבד</h2>
              <p>{c.verification.how}</p>
              <p>
                <strong>תוצאה תקינה:</strong> {c.verification.expected}
              </p>
              {c.verification.code && <CodeBlock {...c.verification.code} />}
            </section>
          </div>

          <aside className="stack" aria-label="מידע נלווה">
            <section aria-labelledby="facts-h" className="card">
              <h2 id="facts-h">מחיר וזמינות</h2>
              <dl className="facts">
                <Fact label="שימוש חינמי" fact={c.free_tier} />
                <Fact label="מחיר" fact={c.pricing} />
                <Fact label="זמינות" fact={c.availability} />
              </dl>
              <p className="muted small">
                גרסה {t.version} · עודכנה {formatHeDateTime(t.published_at)}
              </p>
            </section>

            <section aria-labelledby="ex-h" className="card">
              <h2 id="ex-h">דוגמאות קיימות</h2>
              <ul className="plain-list">
                {c.examples.map((e) => (
                  <li key={e.url}>
                    <a href={e.url} target="_blank" rel="noopener noreferrer">
                      {e.title}
                    </a>
                    <br />
                    <span
                      className={
                        e.basis === "run"
                          ? "badge badge-ok"
                          : "badge badge-muted"
                      }
                    >
                      {e.basis === "run" ? "אומתה בהרצה" : "מבוססת תיעוד"}
                    </span>
                    {e.note && <span className="muted small"> {e.note}</span>}
                  </li>
                ))}
              </ul>
            </section>

            {t.evaluations.length > 0 && (
              <section aria-labelledby="rank-h" className="card">
                <h2 id="rank-h">בדירוג</h2>
                <ul className="plain-list">
                  {t.evaluations.map((e) => (
                    <li key={e.task_id}>
                      <Link href={`/rankings#task-${e.task_id}`}>
                        {e.task_name}
                      </Link>
                      <span className="muted small">
                        {" "}
                        · הוערך {formatHeDate(e.evaluated_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="src-h" className="card">
              <h2 id="src-h">מקורות</h2>
              <ul className="plain-list">
                {c.sources.map((s) => (
                  <li key={s.url}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                    >
                      {s.title}
                    </a>
                    <span className="muted small">
                      {" "}
                      · {s.publisher} · נבדק {formatHeDate(s.accessed)}
                    </span>
                  </li>
                ))}
              </ul>
              {c.claims.length > 0 && (
                <details className="claims">
                  <summary>ראיות לטענות המרכזיות ({c.claims.length})</summary>
                  <ul>
                    {c.claims.map((cl) => (
                      <li key={cl.text}>
                        {cl.text}
                        <blockquote dir="ltr" lang="en">
                          “{cl.evidence_quote}” —{" "}
                          <a
                            href={cl.evidence_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            source
                          </a>
                        </blockquote>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          </aside>
        </div>
      </details>
    </article>
  );
}
