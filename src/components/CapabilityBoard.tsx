"use client";

import { useEffect, useState } from "react";
import { CapTile } from "./CapTile";
import { PAGE_SIZE, agoLabel, isFresh, type Capability } from "@/lib/capabilities";

type View = "grid" | "list";
const VIEW_KEY = "ais:view";

/** The dashboard: capabilities to try, 10 at a time, tiles or rows. */
export function CapabilityBoard({ caps, now }: { caps: Capability[]; now: number }) {
  const [view, setView] = useState<View>("grid");
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved view after hydration
      if (v === "list" || v === "grid") setView(v);
    } catch {
      /* ignore */
    }
  }, []);

  const changeView = (v: View) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="board">
      <div className="board-head">
        <h1>מה אפשר לנסות היום</h1>
        <div className="pills view-toggle" role="group" aria-label="תצוגה">
          <button type="button" aria-pressed={view === "grid"} onClick={() => changeView("grid")} aria-label="קוביות" title="קוביות">
            <span className="vt vt-grid" aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={view === "list"} onClick={() => changeView("list")} aria-label="שורות" title="שורות">
            <span className="vt vt-list" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className={`tiles is-${view}`}>
        {caps.slice(0, limit).map((c, i) => (
          <CapTile key={c.slug} c={c} index={i} fresh={isFresh(c, now)} ago={agoLabel(c.added, now)} />
        ))}
      </ul>

      {caps.length > limit && (
        <button type="button" className="btn btn-ghost board-more" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          הצג עוד ({caps.length - limit})
        </button>
      )}
    </div>
  );
}
