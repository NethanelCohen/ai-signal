"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { ToolCard } from "./ToolCard";
import { searchTools, type TaskLite, type ToolLite } from "@/lib/tools";

/** One field for a tool name or a task; up to three matches with a direct action each. */
export function DashboardSearch({ tools, tasks }: { tools: ToolLite[]; tasks: TaskLite[] }) {
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const hits = useMemo(() => searchTools(dq, tools, tasks, 3), [dq, tools, tasks]);
  const task = hits.find((h) => h.task)?.task ?? null;
  const featured = tasks.filter((t) => t.featured);
  const has = dq.trim().length > 0;

  return (
    <div className="dash-search">
      <form role="search" className="finder-box" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="dash-q" className="sr-only">
          שם כלי או משימה
        </label>
        <span className="finder-icon">
          <Icon name="search" />
        </span>
        <input
          id="dash-q"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="שם כלי או משימה, למשל: לסכם PDF"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-describedby="dash-q-status"
        />
        {q && (
          <button type="button" className="finder-clear" onClick={() => setQ("")} aria-label="נקה חיפוש">
            ×
          </button>
        )}
      </form>

      <p id="dash-q-status" className="sr-only" aria-live="polite">
        {has ? (hits.length ? `${hits.length} תוצאות` : "לא נמצאו תוצאות") : ""}
      </p>

      {!has && (
        <div className="chips" aria-label="משימות נפוצות">
          {featured.map((t) => (
            <button key={t.id} type="button" className="need-chip" onClick={() => setQ(t.name)}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      {has && (
        <div className="search-results">
          {hits.length === 0 ? (
            <p className="muted">
              לא נמצא כלי מתאים. <Link href={`/catalog?q=${encodeURIComponent(dq.trim())}`}>חפשו בכל הכלים</Link>
            </p>
          ) : (
            <>
              {hits.map((h, i) => (
                <ToolCard key={h.tool.slug} tool={h.tool} reason={h.reason} task={h.task} index={i} />
              ))}
              {task && (
                <Link className="more-link" href={`/do/${task.id}`}>
                  השוואה מלאה: {task.name} ←
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
