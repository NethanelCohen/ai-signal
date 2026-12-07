"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { IDEA_DRAFT_KEY as DRAFT_KEY, searchTasks, searchToolNames, type TaskLite, type ToolLite } from "@/lib/tools";

/** Task-first: what the user wants to do -> up to three ready plans, plus a personal plan built with their own AI. */
export function DashboardSearch({ tools, tasks }: { tools: ToolLite[]; tasks: TaskLite[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const hits = useMemo(() => searchTasks(dq, tasks, 3), [dq, tasks]);
  const names = useMemo(() => searchToolNames(dq, tools, 2), [dq, tools]);
  const featured = tasks.filter((t) => t.featured);
  const has = dq.trim().length > 0;

  const personal = () => {
    try {
      window.sessionStorage.setItem(DRAFT_KEY, q.trim());
    } catch {
      /* ignore */
    }
    router.push("/idea");
  };

  return (
    <div className="dash-search">
      <form
        role="search"
        className="finder-box"
        onSubmit={(e) => {
          e.preventDefault();
          if (hits[0]) router.push(`/do/${hits[0].id}`);
          else if (q.trim()) personal();
        }}
      >
        <label htmlFor="dash-q" className="sr-only">
          מה אתה רוצה לעשות?
        </label>
        <span className="finder-icon">
          <Icon name="search" />
        </span>
        <input
          id="dash-q"
          type="search"
          autoComplete="off"
          enterKeyHint="go"
          placeholder="למשל: לסכם PDF ארוך, לבנות אתר לעסק"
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
        {has ? (hits.length ? `${hits.length} מסלולים` : "אין מסלול מוכן, אפשר לבנות תוכנית אישית") : ""}
      </p>

      {!has && (
        <div className="chips" aria-label="משימות נפוצות">
          {featured.map((t) => (
            <Link key={t.id} href={`/do/${t.id}`} className="need-chip">
              {t.name}
            </Link>
          ))}
        </div>
      )}

      {has && (
        <div className="search-results">
          {hits.map((t, i) => (
            <article key={t.id} className="tool-card task-hit" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="tool-main">
                <h3 className="tool-name">{t.name}</h3>
                <p className="tool-line">{t.plan?.outcome ?? t.description}</p>
              </div>
              <div className="tool-act">
                <Link href={`/do/${t.id}`} className="btn btn-glow">
                  <Icon name="play" size={18} /> התחל במסלול
                </Link>
              </div>
            </article>
          ))}
          <button type="button" className={hits.length ? "personal-cta" : "personal-cta is-main"} onClick={personal}>
            <Icon name="spark" size={18} />
            <span>
              <strong>{hits.length ? "לא בדיוק זה? בנו תוכנית אישית" : "בנו תוכנית אישית לרעיון הזה"}</strong>
              <span className="small muted"> · עם Claude או ChatGPT שלכם</span>
            </span>
          </button>
          {names.length > 0 && (
            <p className="small muted">
              מחפשים כלי?{" "}
              {names.map((t, i) => (
                <span key={t.slug}>
                  {i > 0 && " · "}
                  <Link href={`/topics/${t.slug}`}>
                    <bdi>{t.name}</bdi>
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
