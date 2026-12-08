"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import type { Capability } from "@/lib/capabilities";

const key = (slug: string) => `ais:cap:${slug}`;
const HASH = "#try";

type Win = { i: number; url: string; label: string; mode: "frame" | "outside" };
const domain = (u: string) => new URL(u).hostname.replace(/^www\./, "");

/** Side-by-side window on desktop; null when the browser blocked it. No opener link back to the site. */
function openSideWindow(url: string): boolean {
  const s = window.screen as Screen & { availLeft?: number; availTop?: number };
  const w = Math.min(620, Math.round(s.availWidth * 0.45));
  const win = window.open("", "ais-side", `popup=yes,width=${w},height=${s.availHeight},left=${s.availLeft ?? 0},top=${s.availTop ?? 0}`);
  if (!win) return false;
  win.opener = null;
  win.location.href = url;
  win.focus();
  return true;
}

/**
 * "ננסה יחד" task mode: a full-screen layer over the site with one centered task card at a time.
 * "בוצע" marks the task and slides to the next open one; progress is always shown (in the layer's
 * header, and in a bar pinned to the bottom of the page when the layer is closed). Progress is kept
 * on this device.
 *
 * "Open" steps open as a mini window inside the task layer (iframe) when the service allows being
 * framed (checked server-side by /api/frame); the task card, progress and "בוצע/דלג" stay around it.
 * Services that refuse framing open in a side window on desktop, or a new tab on mobile, and the card
 * shows that the service is open elsewhere, so the user comes back and taps "בוצע".
 */
export function CapGuide({ slug, title, guide }: { slug: string; title: string; guide: Capability["guide"] }) {
  const steps = guide.steps;
  const total = steps.length;
  const [done, setDone] = useState<number[]>([]);
  const [at, setAt] = useState(0); // 0..total (total = finish card)
  const [open, setOpen] = useState(false);
  const [frames, setFrames] = useState<Record<string, boolean> | null>(null);
  const [win, setWin] = useState<Win | null>(null);
  const layer = useRef<HTMLDivElement>(null);

  const firstOpen = useCallback((d: number[]) => Array.from({ length: total }, (_, i) => i).find((i) => !d.includes(i)) ?? total, [total]);

  // restore progress
  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(key(slug)) ?? "[]");
      if (Array.isArray(v)) {
        const saved = v.filter((n) => Number.isInteger(n) && n >= 0 && n < total);
        /* eslint-disable react-hooks/set-state-in-effect -- hydrate saved progress after mount */
        setDone(saved);
        setAt(firstOpen(saved));
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      /* ignore */
    }
  }, [slug, total, firstOpen]);

  // "#try" (the hero button) opens task mode
  useEffect(() => {
    const sync = () => setOpen(window.location.hash === HASH);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const show = () => {
    if (window.location.hash !== HASH) window.history.pushState(null, "", HASH);
    setOpen(true);
  };
  const close = useCallback(() => {
    if (window.location.hash === HASH) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    layer.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // which "open" links may show inside the site (fetched once, when task mode first opens)
  useEffect(() => {
    if (!open || frames) return;
    const ctl = new AbortController();
    fetch(`/api/frame?slug=${encodeURIComponent(slug)}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { embeddable: {} }))
      .then((j: { embeddable?: Record<string, boolean> }) => setFrames(j.embeddable ?? {}))
      .catch(() => {});
    return () => ctl.abort();
  }, [open, frames, slug]);

  const openStep = (e: React.MouseEvent<HTMLAnchorElement>, i: number, url: string, label: string) => {
    if (frames?.[url]) {
      e.preventDefault();
      setWin({ i, url, label, mode: "frame" });
      return;
    }
    // blocked (or unknown): desktop gets a window beside the site; mobile follows the link to a new tab
    if (window.matchMedia("(min-width: 900px) and (pointer: fine)").matches && openSideWindow(url)) e.preventDefault();
    setWin({ i, url, label, mode: "outside" });
  };
  const reopen = (url: string) => {
    if (!(window.matchMedia("(min-width: 900px) and (pointer: fine)").matches && openSideWindow(url))) window.open(url, "_blank", "noopener");
  };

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

  const frameOpen = win?.mode === "frame" && win.i === at;
  const count = done.length;
  const finished = count === total;
  const pct = `${Math.round((count / total) * 100)}%`;

  return (
    <>
      {/* always-visible progress while reading the page */}
      <div className="try-dock" hidden={open}>
        <button type="button" className="try-dock-btn" onClick={show}>
          <span className="try-dock-text">
            <strong>ננסה יחד</strong>
            <span className="small">{finished ? "בוצע" : `${count} מתוך ${total}`}</span>
          </span>
          <span className="mini-bar" style={{ "--p": pct } as React.CSSProperties} aria-hidden="true" />
          <span className="try-dock-go">{count === 0 ? "התחל" : finished ? "שוב" : "המשך"} ←</span>
        </button>
      </div>

      {open && (
        <div className={frameOpen ? "task-layer has-frame" : "task-layer"} role="dialog" aria-modal="true" aria-label={`ננסה יחד: ${title}`} ref={layer} tabIndex={-1}>
          <header className="task-layer-head">
            <div className="task-layer-row">
              <button type="button" className="task-close" onClick={close} aria-label="סגור וחזור לדף">
                ×
              </button>
              <span className="task-layer-title">{title}</span>
              <span className="task-layer-count" aria-live="polite">
                {at < total ? `${at + 1}/${total}` : "סיום"}
              </span>
            </div>
            <span className="task-progress" style={{ "--p": pct } as React.CSSProperties} aria-hidden="true" />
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
          </header>

          <div className="task-stage">
            <div className="carousel-viewport">
              <ol className="carousel-track" style={{ "--at": at } as React.CSSProperties}>
                {steps.map((s, i) => {
                  const isDone = done.includes(i);
                  const active = at === i;
                  return (
                    <li key={s.title} className={isDone ? "task-card is-done" : "task-card"} aria-hidden={!active} inert={!active}>
                      <span className="task-num">{isDone ? <Icon name="check" size={20} /> : i + 1}</span>
                      {isDone && <span className="task-badge">בוצע</span>}
                      <h3 className="task-title">{s.title}</h3>
                      {s.detail && <p className="task-detail">{s.detail}</p>}
                      {s.action?.kind === "open" &&
                        (win?.i === i && win.mode === "outside" ? (
                          <div className="task-outside" role="status">
                            <span>
                              <Icon name="external" size={16} /> {domain(win.url)} פתוח בחלון נפרד
                            </span>
                            <button type="button" className="link-btn" onClick={() => reopen(win.url)}>
                              פתח שוב
                            </button>
                          </div>
                        ) : (
                          <a
                            href={s.action.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost"
                            onClick={(e) => s.action?.kind === "open" && openStep(e, i, s.action.url, s.action.label)}
                          >
                            <Icon name="external" size={18} /> {s.action.label}
                          </a>
                        ))}
                      {s.action?.kind === "copy" && (
                        <div className="task-prompt">
                          <pre dir="auto">{s.action.text}</pre>
                          <CopyButton text={s.action.text} label={s.action.label ?? "העתק פרומפט"} className="btn btn-ghost btn-sm" />
                        </div>
                      )}
                    </li>
                  );
                })}
                <li className={finished ? "task-card task-finish is-finished" : "task-card task-finish"} aria-hidden={at !== total} inert={at !== total}>
                  <span className="task-num">
                    <Icon name="check" size={20} />
                  </span>
                  <h3 className="task-title">{finished ? "עשיתם את זה!" : "כמעט שם"}</h3>
                  <p className="task-detail">{guide.done_when}</p>
                  {!finished && <p className="small muted">נשארו {total - count} משימות פתוחות.</p>}
                </li>
              </ol>
            </div>
            {frameOpen && win && (
              <section className="mini-win" aria-label={`${win.label} בתוך האתר`}>
                <div className="mini-win-bar">
                  <span className="mini-win-host" dir="ltr">
                    {domain(win.url)}
                  </span>
                  <a href={win.url} target="_blank" rel="noopener noreferrer" className="link-btn">
                    <Icon name="external" size={15} /> בלשונית
                  </a>
                  <button type="button" className="mini-win-close" onClick={() => setWin(null)} aria-label="סגור את החלון">
                    ×
                  </button>
                </div>
                <iframe
                  src={win.url}
                  title={win.label}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
                  allow="clipboard-write; fullscreen"
                  referrerPolicy="no-referrer"
                />
              </section>
            )}
          </div>

          <footer className="task-layer-foot">
            {at < total ? (
              done.includes(at) ? (
                <>
                  <button type="button" className="btn btn-glow" onClick={() => setAt(Math.min(at + 1, total))}>
                    למשימה הבאה ←
                  </button>
                  <button type="button" className="link-btn" onClick={() => undo(at)}>
                    בטל סימון
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-glow" onClick={() => complete(at)}>
                    <Icon name="check" size={18} /> בוצע
                  </button>
                  {at < total - 1 && (
                    <button type="button" className="link-btn" onClick={() => setAt(at + 1)}>
                      דלג
                    </button>
                  )}
                </>
              )
            ) : finished ? (
              <>
                <button type="button" className="btn btn-glow" onClick={close}>
                  חזרה לדף
                </button>
                <button type="button" className="link-btn" onClick={restart}>
                  להתחיל מחדש
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-glow" onClick={() => setAt(firstOpen(done))}>
                למשימה הפתוחה ←
              </button>
            )}
            {at > 0 && (
              <button type="button" className="link-btn task-back" onClick={() => setAt(at - 1)}>
                → הקודמת
              </button>
            )}
          </footer>
        </div>
      )}
    </>
  );
}
