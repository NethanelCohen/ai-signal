"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { PlanRunner } from "./PlanRunner";
import { toRunnable } from "@/lib/ai-plan";
import { readIdeas, removeIdea, subscribeIdeas } from "@/lib/ai-client";
import type { ToolLite } from "@/lib/tools";

const noop = () => () => {};

/** A personal plan saved in this browser, walked through with PlanRunner. */
export function IdeaView({ id, tools }: { id: string; tools: ToolLite[] }) {
  const router = useRouter();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const saved = useSyncExternalStore(subscribeIdeas, () => readIdeas().find((x) => x.id === id) ?? null, () => null);

  if (!mounted) return null;
  if (!saved)
    return (
      <div className="empty-state">
        <h1>התוכנית לא נמצאה בדפדפן הזה</h1>
        <p className="muted">תוכניות אישיות נשמרות רק במכשיר שבו נבנו.</p>
        <Link href="/idea" className="btn btn-glow">
          <Icon name="spark" size={18} /> בנו תוכנית חדשה
        </Link>
      </div>
    );

  const task = toRunnable(`idea-${id}`, saved.plan);
  return (
    <>
      <h1>{saved.plan.title}</h1>
      <p className="idea-quote small muted">
        הרעיון שלכם: <q>{saved.idea}</q>
      </p>
      {saved.plan.caution && (
        <p className="data-notice small" role="note">
          <Icon name="shield" size={16} /> {saved.plan.caution}
        </p>
      )}
      <PlanRunner task={task} tools={tools} home={`/idea/${id}`} />
      <p className="small muted idea-foot">
        נבנתה עם {saved.provider === "anthropic" ? "Claude" : "OpenAI"} מהמפתח שלכם ונשמרה רק בדפדפן הזה.{" "}
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            removeIdea(id);
            router.push("/idea");
          }}
        >
          מחק את התוכנית
        </button>
      </p>
    </>
  );
}
