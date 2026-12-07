"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { actionLabel, type HistoryItem } from "@/lib/history";
import { clearHistory, readHistory, subscribeHistory } from "@/lib/client-store";

const EMPTY: HistoryItem[] = [];

/** "המשך מאיפה שעצרת" — last three activities, stored only in this browser. */
export function ContinueList() {
  const items = useSyncExternalStore(subscribeHistory, readHistory, () => EMPTY).slice(0, 3);
  if (items.length === 0) return <p className="muted continue-empty">עוד אין פעילות. כלים ומדריכים שתפתחו יופיעו כאן.</p>;
  return (
    <>
      <ul className="continue-list">
        {items.map((it) => (
          <li key={it.slug} className="continue-item">
            <span className="continue-text">
              <strong>{it.title}</strong>
              <span className="muted small">
                <bdi>{it.tool}</bdi>
              </span>
            </span>
            <Link href={it.href} className="btn btn-ghost btn-sm">
              {actionLabel(it)}
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="link-btn small" onClick={clearHistory}>
        נקה היסטוריה
      </button>
    </>
  );
}
