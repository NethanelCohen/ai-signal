"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { matchTasks } from "@/lib/task-match";
import type { TaskSummary } from "@/lib/queries";
import { Icon } from "./Icon";

/** "מה אתה רוצה לעשות עכשיו?" — instant, keyboard-friendly task search over a small local list. */
export function TaskFinder({ tasks }: { tasks: TaskSummary[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => (q.trim() ? matchTasks(q, tasks).map((m) => m.task) : []), [q, tasks]);
  const featured = tasks.filter((t) => t.featured);
  const shown = q.trim() ? results : [];

  const go = (id: string) => router.push(`/do/${id}`);

  return (
    <div className="finder">
      <form
        role="search"
        className="finder-box"
        onSubmit={(e) => {
          e.preventDefault();
          if (shown[active]) go(shown[active].id);
          else if (q.trim()) router.push(`/catalog?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <label htmlFor="task-q" className="sr-only">
          מה אתה רוצה לעשות עכשיו?
        </label>
        <span className="finder-icon">
          <Icon name="search" />
        </span>
        <input
          id="task-q"
          type="search"
          autoComplete="off"
          placeholder="למשל: לסכם PDF, להפוך פגישה למשימות, לכתוב בדיקות…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (!shown.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % shown.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + shown.length) % shown.length);
            }
          }}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={shown[active] ? `${listId}-${shown[active].id}` : undefined}
        />
        <button type="submit" className="btn btn-glow">
          מצא כלי
        </button>
      </form>

      <div aria-live="polite" className="sr-only">
        {q.trim() ? (shown.length ? `${shown.length} משימות מתאימות` : "לא נמצאה משימה מתאימה") : ""}
      </div>

      {q.trim() && (
        <ul id={listId} role="listbox" className="finder-results" aria-label="משימות מתאימות">
          {shown.map((t, i) => (
            <li
              key={t.id}
              id={`${listId}-${t.id}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "finder-item is-active" : "finder-item"}
              style={{ animationDelay: `${i * 40}ms` }}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(t.id)}
            >
              <span className="task-icon">
                <Icon name={t.icon} />
              </span>
              <span className="finder-text">
                <strong>{t.name}</strong>
                <span className="muted small">{t.pick_names.join(" · ")}</span>
              </span>
              <span className="finder-arrow" aria-hidden="true">
                <Icon name="arrow" size={18} />
              </span>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="finder-empty" role="option" aria-selected={false}>
              לא מצאנו משימה מוכנה. <Link href={`/catalog?q=${encodeURIComponent(q.trim())}`}>חפשו בקטלוג ←</Link>
            </li>
          )}
        </ul>
      )}

      <div className="chips" aria-label="צרכים נפוצים">
        {featured.map((t) => (
          <Link key={t.id} href={`/do/${t.id}`} className="need-chip">
            <Icon name={t.icon} size={18} />
            {t.name}
          </Link>
        ))}
      </div>
    </div>
  );
}
