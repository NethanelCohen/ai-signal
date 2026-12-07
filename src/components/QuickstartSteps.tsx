"use client";

import { useEffect, useState } from "react";
import { readSteps, recordActivity, writeSteps } from "@/lib/client-store";

/** Quickstart steps with local "done" marks; progress feeds "המשך מאיפה שעצרת". */
export function QuickstartSteps({ slug, tool, steps }: { slug: string; tool: string; steps: string[] }) {
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    setDone(readSteps(slug)); // eslint-disable-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount
    recordActivity({ slug, tool, kind: "guide", title: "מדריך התחלה מהירה", href: `/topics/${slug}#quickstart` });
  }, [slug, tool]);

  const toggle = (i: number) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    writeSteps(slug, next);
    const count = next.length;
    if (count === 0) return;
    const nextStep = Array.from({ length: steps.length }, (_, k) => k).find((k) => !next.includes(k));
    recordActivity({
      slug,
      tool,
      kind: "step",
      title: nextStep === undefined ? "כל השלבים הושלמו" : `שלב ${nextStep + 1} מתוך ${steps.length}`,
      href: `/topics/${slug}#qs-step-${(nextStep ?? steps.length - 1) + 1}`,
    });
  };

  return (
    <ol className="qs-steps checkable">
      {steps.map((st, i) => (
        <li key={st} id={`qs-step-${i + 1}`} className={done.includes(i) ? "is-done" : undefined}>
          <label>
            <input type="checkbox" checked={done.includes(i)} onChange={() => toggle(i)} aria-label={`סמנו ששלב ${i + 1} בוצע`} />
            <span>{st}</span>
          </label>
        </li>
      ))}
    </ol>
  );
}
