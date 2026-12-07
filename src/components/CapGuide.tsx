"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import type { Capability } from "@/lib/capabilities";

const key = (slug: string) => `ais:cap:${slug}`;

/**
 * "ננסה יחד" as a task carousel: one card per step. "בוצע" marks it done and slides to the next
 * open task; after the last one a finish card shows the done-when check. Progress stays on this device.
 */
export function CapGuide({ slug, guide }: { slug: string; guide: Capability["guide"] }) {
  const steps = guide.steps;
  const total = steps.length;
  const [done, setDone] = useState<number[]>([]);
  const [at, setAt] = useState(0); // 0..total (total = finish card)

  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(key(slug)) ?? "[]");
      if (Array.isArray(v)) {
        const saved = v.filter((n) => Number.isInteger(n) && n >= 0 && n < total);
        const next = Array.from({ length: total }, (_, i) => i).find((i) => !saved.includes(i));
        /* eslint-disable react-hooks/set-state-in-effect -- hydrate saved progress after mount */
        setDone(saved);
        setAt(next ?? total);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      /* ignore */
    }
  }, [slug, total]);

  const save = (next: number[]) => {
    setDone(next);
    try {
      window.localStorage.setItem(key(slug), JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const complete = (i: number) => {
    const next = done.includes(i) ? done : [...done, i];
    save(next);
    const after = [...Array.from({ length: total - i - 1 }, (_, k) => i + 1 + k), ...Array.from({ length: i }, (_, k) => k)].find((k) => !next.includes(k));
    window.setTimeout(() => setAt(after ?? total), 250);
  };
  const undo = (i: number) => save(done.filter((x) => x !== i));
  const restart = () => {
    save([]);
    setAt(0);
  };

  const finished = done.length === total;

  return (
    <div className="carousel">
      <div className="carousel-top">
        <span className="small muted" aria-live="polite">
          {at < total ? `משימה ${at + 1} מתוך ${total}` : "סיימתם"} · {done.length} בוצעו
        </span>
        <div className="carousel-dots" role="tablist" aria-label="משימות">
          {steps.map((s, i) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={at === i}
              aria-label={`משימה ${i + 1}${done.includes(i) ? " (בוצעה)" : ""}`}
              className={done.includes(i) ? "is-done" : undefined}
              onClick={() => setAt(i)}
            />
          ))}
        </div>
      </div>

      <div className="carousel-viewport">
        <ol className="carousel-track" style={{ "--at": at } as React.CSSProperties}>
          {steps.map((s, i) => {
            const isDone = done.includes(i);
            const active = at === i;
            return (
              <li key={s.title} className={isDone ? "task-card is-done" : "task-card"} aria-hidden={!active} inert={!active}>
                <div className="task-head">
                  <span className="task-num">{isDone ? <Icon name="check" size={18} /> : i + 1}</span>
                  {isDone && <span className="task-badge">בוצע</span>}
                </div>
                <h3 className="task-title">{s.title}</h3>
                {s.detail && <p className="task-detail">{s.detail}</p>}
                {s.action?.kind === "open" && (
                  <a href={s.action.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                    <Icon name="external" size={18} /> {s.action.label}
                    <span className="sr-only"> (נפתח בלשונית חדשה)</span>
                  </a>
                )}
                {s.action?.kind === "copy" && (
                  <div className="task-prompt">
                    <pre dir="auto">{s.action.text}</pre>
                    <CopyButton text={s.action.text} label={s.action.label ?? "העתק פרומפט"} className="btn btn-ghost btn-sm" />
                  </div>
                )}
                <div className="task-actions">
                  {isDone ? (
                    <>
                      <button type="button" className="btn btn-glow" onClick={() => setAt(Math.min(i + 1, total))}>
                        למשימה הבאה ←
                      </button>
                      <button type="button" className="link-btn" onClick={() => undo(i)}>
                        בטל סימון
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn-glow" onClick={() => complete(i)}>
                        <Icon name="check" size={18} /> בוצע
                      </button>
                      {i < total - 1 && (
                        <button type="button" className="link-btn" onClick={() => setAt(i + 1)}>
                          דלג
                        </button>
                      )}
                    </>
                  )}
                  {i > 0 && (
                    <button type="button" className="link-btn task-back" onClick={() => setAt(i - 1)}>
                      → הקודמת
                    </button>
                  )}
                </div>
              </li>
            );
          })}
          <li className={finished ? "task-card task-finish is-finished" : "task-card task-finish"} aria-hidden={at !== total} inert={at !== total}>
            <span className="task-num">
              <Icon name="check" size={18} />
            </span>
            <h3 className="task-title">{finished ? "עשיתם את זה!" : "כמעט שם"}</h3>
            <p className="task-detail">{guide.done_when}</p>
            {!finished && <p className="small muted">נשארו {total - done.length} משימות פתוחות.</p>}
            <div className="task-actions">
              {finished ? (
                <button type="button" className="link-btn" onClick={restart}>
                  להתחיל מחדש
                </button>
              ) : (
                <button type="button" className="btn btn-glow" onClick={() => setAt(Array.from({ length: total }, (_, k) => k).find((k) => !done.includes(k)) ?? 0)}>
                  למשימה הפתוחה ←
                </button>
              )}
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
