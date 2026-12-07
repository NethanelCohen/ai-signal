"use client";

import { useEffect } from "react";

/** Streamed content appears after the browser applied the #hash: scroll to it and mark it once it exists. */
export function HashFocus() {
  useEffect(() => {
    const apply = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) return;
      document.querySelectorAll(".is-target").forEach((x) => x.classList.remove("is-target"));
      el.classList.add("is-target");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);
  return null;
}
