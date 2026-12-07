"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { copyText } from "@/lib/copy";

export function CopyButton({
  text,
  label = "העתק פרומפט",
  className = "btn btn-ghost",
  onCopied,
}: {
  text: string;
  label?: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const manualRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "fail") manualRef.current?.select();
  }, [state]);
  const copy = async () => {
    const ok = await copyText(text);
    setState(ok ? "ok" : "fail");
    if (ok) {
      onCopied?.();
      setTimeout(() => setState("idle"), 2200);
    }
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
