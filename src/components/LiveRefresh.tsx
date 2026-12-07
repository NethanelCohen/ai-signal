"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Polls the rankings version and refreshes the page when a new evaluation is published. */
export function LiveRefresh({ version, intervalMs = 60_000 }: { version: string; intervalMs?: number }) {
  const router = useRouter();
  const current = useRef(version);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    current.current = version;
  }, [version]);

  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/rankings/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version: v } = (await res.json()) as { version: string };
        if (v !== current.current) {
          current.current = v;
          setNotice("הדירוג עודכן בעקבות הערכה חדשה");
          router.refresh();
        }
      } catch {
        /* offline: try again next tick */
      }
    };
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, router]);

  return (
    <p className="live-notice" role="status" aria-live="polite">
      {notice}
    </p>
  );
}
