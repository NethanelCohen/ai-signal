"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { ToolCard } from "./ToolCard";
import { normalize } from "@/lib/task-match";
import type { TaskLite, ToolLite } from "@/lib/tools";

/** "כל הכלים": every published tool, instant search + one category filter. */
export function ToolList({
  tools,
  tasks,
  categoryLabels,
  initialQ = "",
  initialCategory = "",
}: {
  tools: ToolLite[];
  tasks: TaskLite[];
  categoryLabels: Record<string, string>;
  initialQ?: string;
  initialCategory?: string;
}) {
  const [q, setQ] = useState(initialQ);
  const [cat, setCat] = useState(initialCategory);
  const dq = useDeferredValue(q);
  const categories = useMemo(() => [...new Set(tools.map((t) => t.category))].sort(), [tools]);

  const shown = useMemo(() => {
    const n = normalize(dq);
    const taskText = new Map<string, string>();
    for (const t of tasks) for (const p of t.picks) taskText.set(p.slug, `${taskText.get(p.slug) ?? ""} ${t.name} ${t.keywords.join(" ")}`);
    return tools.filter((t) => {
      if (cat && t.category !== cat) return false;
      if (!n) return true;
      const hay = normalize([t.name, t.goal, ...t.aliases, ...t.tags, taskText.get(t.slug) ?? ""].join(" "));
      return n.split(" ").every((w) => hay.includes(w));
    });
  }, [tools, tasks, dq, cat]);

  useEffect(() => {
    const u = new URL(window.location.href);
    for (const [k, v] of [["q", dq.trim()], ["category", cat]] as const) {
      if (v) u.searchParams.set(k, v);
      else u.searchParams.delete(k);
    }
    window.history.replaceState(window.history.state, "", u);
  }, [dq, cat]);

  return (
    <>
      <div className="list-tools" role="search">
        <label className="finder-box slim">
          <span className="finder-icon">
            <Icon name="search" />
          </span>
          <span className="sr-only">חיפוש כלי</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש לפי שם או משימה" autoComplete="off" />
        </label>
        <div className="seg" role="group" aria-label="סינון לפי תחום">
          <button type="button" aria-pressed={!cat} onClick={() => setCat("")}>
            הכול
          </button>
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(cat === c ? "" : c)}>
              {categoryLabels[c] ?? c}
            </button>
          ))}
        </div>
      </div>
      <p className="muted small" aria-live="polite">
        {shown.length} כלים
      </p>
      {shown.length === 0 ? (
        <p className="muted">לא נמצא כלי. נסו מילה אחרת או הסירו את הסינון.</p>
      ) : (
        <div className="tool-grid">
          {shown.map((t, i) => (
            <ToolCard key={t.slug} tool={t} index={i} headingLevel={2} />
          ))}
        </div>
      )}
    </>
  );
}
