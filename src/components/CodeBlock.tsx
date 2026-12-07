"use client";

import { useState } from "react";

export function CodeBlock({ label, lang, content }: { label: string; lang: string; content: string }) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    setTimeout(() => setCopied("idle"), 2000);
  };
  return (
    <figure className="code-block">
      <figcaption>
        <span>{label}</span>
        <span className="code-lang" dir="ltr">
          {lang}
        </span>
        <button type="button" onClick={copy} className="copy-btn" aria-label={`העתקת ${label}`}>
          {copied === "ok" ? "הועתק ✓" : copied === "fail" ? "ההעתקה נכשלה" : "העתקה"}
        </button>
        <span className="sr-only" aria-live="polite">
          {copied === "ok" ? "הקוד הועתק" : ""}
        </span>
      </figcaption>
      <pre dir="ltr" tabIndex={0}>
        <code>{content}</code>
      </pre>
    </figure>
  );
}
