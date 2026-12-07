"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import type { Capability } from "@/lib/capabilities";

const key = (slug: string) => `ais:cap:${slug}`;

/** Walks the user through trying the capability: one action per step, progress kept on this device. */
export function CapGuide({ slug, guide }: { slug: string; guide: Capability["guide"] }) {
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(key(slug)) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate saved progress after mount
      if (Array.isArray(v)) setDone(v.filter((n) => Number.isInteger(n) && n < guide.steps.length));
    } catch {
      /* ignore */
    }
  }, [slug, guide.steps.length]);

  const toggle = (i: number) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    try {
      window.localStorage.setItem(key(slug), JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const count = done.length;
  const total = guide.steps.length;
  const finished = count === total;
  const current = guide.steps.findIndex((_, i) => !done.includes(i));

  return (
    <div className="guide">
      <div className="guide-progress" aria-live="polite">
        <span className="guide-bar" style={{ "--p": `${Math.round((count / total) * 100)}%` } as React.CSSProperties} aria-hidden="true" />
        <span className="small muted">{finished ? "עשיתם את זה" : `${count} מתוך ${total}`}</span>
      </div>
      <ol className="guide-steps">
        {guide.steps.map((s, i) => (
          <li key={s.title} id={`step-${i + 1}`} className={done.includes(i) ? "is-done" : i === current ? "is-current" : undefined}>
            <label className="guide-check">
              <input type="checkbox" checked={done.includes(i)} onChange={() => toggle(i)} aria-label={`סמנו ששלב ${i + 1} בוצע`} />
              <span className="guide-num" aria-hidden="true">
                {done.includes(i) ? <Icon name="check" size={16} /> : i + 1}
              </span>
            </label>
            <div className="guide-body">
              <strong>{s.title}</strong>
              {s.detail && <p>{s.detail}</p>}
              {s.action?.kind === "open" && (
                <a href={s.action.url} target="_blank" rel="noopener noreferrer" className={i === current ? "btn btn-glow btn-sm" : "btn btn-ghost btn-sm"}>
                  <Icon name="external" size={16} /> {s.action.label}
                  <span className="sr-only"> (נפתח בלשונית חדשה)</span>
                </a>
              )}
              {s.action?.kind === "copy" && (
                <>
                  <pre className="guide-prompt" dir="auto">
                    {s.action.text}
                  </pre>
                  <CopyButton text={s.action.text} label={s.action.label ?? "העתק פרומפט"} className={i === current ? "btn btn-glow btn-sm" : "btn btn-ghost btn-sm"} />
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className={finished ? "guide-done is-finished" : "guide-done"}>
        <Icon name="check" size={18} /> {guide.done_when}
      </p>
    </div>
  );
}
