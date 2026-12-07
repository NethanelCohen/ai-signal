"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

/** Legacy copy path for browsers/webviews that block the async Clipboard API. */
function legacyCopy(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function CopyButton({ text, label = "העתק פרומפט", className = "btn btn-ghost" }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const manualRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "fail") manualRef.current?.select();
  }, [state]);
  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopy(text);
    }
    setState(ok ? "ok" : "fail");
    if (ok) setTimeout(() => setState("idle"), 2200);
  };
  return (
    <>
      <button type="button" onClick={copy} className={`${className} copy ${state === "ok" ? "is-done" : ""}`} data-state={state}>
        <Icon name={state === "ok" ? "check" : "copy"} size={18} />
        <span>{state === "ok" ? "הועתק!" : state === "fail" ? "סמנו והעתיקו ידנית" : label}</span>
        <span className="sr-only" aria-live="polite">
          {state === "ok" ? "הפרומפט הועתק ללוח" : state === "fail" ? "ההעתקה האוטומטית נחסמה. הטקסט מסומן בתיבה שמתחת לכפתור." : ""}
        </span>
      </button>
      {state === "fail" && (
        <textarea ref={manualRef} className="copy-manual" dir="auto" readOnly value={text} rows={4} aria-label="טקסט להעתקה ידנית" onFocus={(e) => e.currentTarget.select()} />
      )}
    </>
  );
}
