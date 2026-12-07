"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { CapTile } from "./CapTile";
import { Icon } from "./Icon";
import { CAP_CATEGORIES, PAGE_SIZE, agoLabel, filterCapabilities, isFresh, type CapFilter, type Capability } from "@/lib/capabilities";

type View = "grid" | "list";
const VIEW_KEY = "ais:view";
const FILTERS: { id: CapFilter; label: string }[] = [
  { id: "all", label: "הכול" },
  { id: "new", label: "חדש השבוע" },
  { id: "free", label: "יש חינם" },
];

/** The dashboard: capabilities to try, 10 at a time, filters + view toggle. */
export function CapabilityBoard({ caps, now, initial }: { caps: Capability[]; now: number; initial: { q: string; filter: CapFilter; category: string } }) {
  const [q, setQ] = useState(initial.q);
  const [filter, setFilter] = useState<CapFilter>(initial.filter);
  const [category, setCategory] = useState(initial.category);
  const [view, setView] = useState<View>("grid");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const dq = useDeferredValue(q);
  const categories = useMemo(() => [...new Set(caps.map((c) => c.category))], [caps]);
  const shown = useMemo(() => filterCapabilities(caps, { q: dq, filter, category }, now), [caps, dq, filter, category, now]);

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
      <div className="board-bar">
        <label className="board-q">
          <Icon name="search" size={18} />
          <span className="sr-only">חיפוש</span>
          <input type="search" value={q} onChange={(e) => reset(() => setQ(e.target.value))} placeholder="חיפוש" autoComplete="off" />
        </label>
        <div className="pills" role="group" aria-label="סינון">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => reset(() => setFilter(f.id))}>
              {f.label}
            </button>
          ))}
          <label className="pill-select">
            <span className="sr-only">תחום</span>
            <select value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
              <option value="">כל התחומים</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {CAP_CATEGORIES[c]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="pills view-toggle" role="group" aria-label="תצוגה">
          <button type="button" aria-pressed={view === "grid"} onClick={() => changeView("grid")} aria-label="אריחים" title="אריחים">
            <span className="vt vt-grid" aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={view === "list"} onClick={() => changeView("list")} aria-label="רשימה" title="רשימה">
            <span className="vt vt-list" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {shown.length} יכולות
      </p>

      {shown.length === 0 ? (
        <p className="muted">
          אין תוצאות.{" "}
          <button type="button" className="link-btn" onClick={() => reset(() => (setQ(""), setFilter("all"), setCategory("")))}>
            נקה סינון
          </button>
        </p>
      ) : (
        <ul className={`tiles is-${view}`}>
          {shown.slice(0, limit).map((c, i) => (
            <CapTile key={c.slug} c={c} index={i} fresh={isFresh(c, now)} ago={agoLabel(c.added, now)} />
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
