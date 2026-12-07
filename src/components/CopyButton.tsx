"use client";

import { useState } from "react";
import { Icon } from "./Icon";

export function CopyButton({ text, label = "העתק פרומפט", className = "btn btn-ghost" }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("fail");
    }
    setTimeout(() => setState("idle"), 2200);
  };
  return (
    <button type="button" onClick={copy} className={`${className} copy ${state === "ok" ? "is-done" : ""}`} data-state={state}>
      <Icon name={state === "ok" ? "check" : "copy"} size={18} />
      <span>{state === "ok" ? "הועתק!" : state === "fail" ? "ההעתקה נכשלה — סמנו ידנית" : label}</span>
      <span className="sr-only" aria-live="polite">
        {state === "ok" ? "הפרומפט הועתק ללוח" : ""}
      </span>
    </button>
  );
}
