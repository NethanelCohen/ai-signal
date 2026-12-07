"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { Mark } from "./Mark";
import { ToolAction } from "./ToolAction";
import { PAGE_SIZE, filterBoard, isNew, type BoardFilter, type ToolLite } from "@/lib/tools";

type View = "grid" | "list";
const VIEW_KEY = "ais:view";
const FILTERS: { id: BoardFilter; label: string }[] = [
  { id: "all", label: "הכול" },
  { id: "new", label: "חדש השבוע" },
  { id: "free", label: "יש חינם" },
];

/** The dashboard: practical AI capabilities, 10 at a time, filter + view toggle. Click opens the detail page. */
export function CapabilityBoard({
  tools,
  categoryLabels,
  initial,
}: {
  tools: ToolLite[];
  categoryLabels: Record<string, string>;
  initial: { q: string; filter: BoardFilter; category: string };
}) {
  const [q, setQ] = useState(initial.q);
  const [filter, setFilter] = useState<BoardFilter>(initial.filter);
  const [category, setCategory] = useState(initial.category);
  const [view, setView] = useState<View>("grid");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const dq = useDeferredValue(q);
  const categories = useMemo(() => [...new Set(tools.map((t) => t.category))].sort(), [tools]);
  const shown = useMemo(() => filterBoard(tools, { q: dq, filter, category }), [tools, dq, filter, category]);

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved view after hydration
      if (v === "list" || v === "grid") setView(v);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const u = new URL(window.location.href);
    for (const [k, v] of [
      ["q", dq.trim()],
      ["filter", filter === "all" ? "" : filter],
      ["category", category],
    ] as const) {
      if (v) u.searchParams.set(k, v);
      else u.searchParams.delete(k);
    }
    window.history.replaceState(window.history.state, "", u);
  }, [dq, filter, category]);

  const changeView = (v: View) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };
  const reset = (fn: () => void) => {
    fn();
    setLimit(PAGE_SIZE);
  };

  return (
    <div className="board">
      <div className="board-bar" role="search">
        <label className="finder-box slim board-q">
          <span className="finder-icon">
            <Icon name="search" />
          </span>
          <span className="sr-only">חיפוש</span>
          <input type="search" value={q} onChange={(e) => reset(() => setQ(e.target.value))} placeholder="חיפוש" autoComplete="off" />
        </label>
        <div className="seg" role="group" aria-label="סינון">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => reset(() => setFilter(f.id))}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="board-cat">
          <span className="sr-only">תחום</span>
          <select value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
            <option value="">כל התחומים</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabels[c] ?? c}
              </option>
            ))}
          </select>
        </label>
        <div className="seg view-toggle" role="group" aria-label="תצוגה">
          <button type="button" aria-pressed={view === "grid"} onClick={() => changeView("grid")} aria-label="כרטיסים" title="כרטיסים">
            <span className="vt vt-grid" aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={view === "list"} onClick={() => changeView("list")} aria-label="רשימה" title="רשימה">
            <span className="vt vt-list" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {shown.length} תוצאות
      </p>

      {shown.length === 0 ? (
        <p className="muted">
          אין תוצאות.{" "}
          <button type="button" className="link-btn" onClick={() => reset(() => (setQ(""), setFilter("all"), setCategory("")))}>
            נקה סינון
          </button>
        </p>
      ) : (
        <ul className={`board-items is-${view}`}>
          {shown.slice(0, limit).map((t, i) => (
            <li key={t.slug} className="cap" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
              <Link href={`/topics/${t.slug}`} className="cap-link">
                <Mark tool={t} size={view === "grid" ? "lg" : "sm"} />
                <span className="cap-text">
                  <span className="cap-name">
                    <bdi>{t.name}</bdi>
                    {isNew(t) && <span className="badge-new">חדש</span>}
                  </span>
                  <span className="cap-line">{t.goal}</span>
                </span>
              </Link>
              <div className="cap-act">
                <ToolAction tool={t} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {shown.length > limit && (
        <button type="button" className="btn btn-ghost board-more" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          הצג עוד ({shown.length - limit})
        </button>
      )}
    </div>
  );
}
