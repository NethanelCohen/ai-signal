"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import { ToolAction } from "./ToolAction";
import { planSteps, type PlanStep, type TaskLite, type ToolLite } from "@/lib/tools";
import { recordActivity } from "@/lib/client-store";

type Saved = { option: string | null; done: number[] };
const key = (id: string) => `ais:plan:${id}`;

function load(id: string): Saved | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(key(id)) ?? "null");
    if (v && Array.isArray(v.done)) return { option: typeof v.option === "string" ? v.option : null, done: v.done.filter(Number.isInteger) };
  } catch {
    /* ignore */
  }
  return null;
}
function save(id: string, s: Saved) {
  try {
    window.localStorage.setItem(key(id), JSON.stringify(s));
  } catch {
    /* storage disabled */
  }
}

/** Walks the user through a task end to end: choose a route, then clear steps with one action each. */
export function PlanRunner({ task, tools, home }: { task: TaskLite & { plan: NonNullable<TaskLite["plan"]> }; tools: ToolLite[]; home?: string }) {
  const base = home ?? `/do/${task.id}`;
  const plan = task.plan;
  const options = plan.question?.options ?? [];
  const [option, setOption] = useState<string | null>(options[0]?.id ?? null);
  const [done, setDone] = useState<number[]>([]);

  useEffect(() => {
    const s = load(task.id);
    /* eslint-disable react-hooks/set-state-in-effect -- hydrate saved progress after mount */
    if (s) {
      if (s.option && options.some((o) => o.id === s.option)) setOption(s.option);
      setDone(s.done);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [task.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const routeSlug = options.find((o) => o.id === option)?.route ?? task.picks[0]?.slug;
  const tool = tools.find((t) => t.slug === routeSlug) ?? null;
  const steps = useMemo(() => planSteps(plan, option), [plan, option]);
  const finished = steps.length > 0 && steps.every((_, i) => done.includes(i));
  const others = task.picks.filter((p) => p.slug !== routeSlug).map((p) => ({ ...p, tool: tools.find((t) => t.slug === p.slug) })).filter((p) => p.tool);

  const remember = (nextDone: number[], nextOption: string | null) => {
    save(task.id, { option: nextOption, done: nextDone });
    const next = steps.findIndex((_, i) => !nextDone.includes(i));
    recordActivity({
      slug: `task-${task.id}`,
      tool: tool?.name ?? task.name,
      kind: nextDone.length ? "step" : "pick",
      title: next === -1 ? `${task.name} · הושלם` : nextDone.length ? `${task.name} · שלב ${next + 1} מתוך ${steps.length}` : task.name,
      href: `${base}${next > 0 ? `#step-${next + 1}` : ""}`,
    });
  };

  const choose = (id: string) => {
    setOption(id);
    setDone([]);
    remember([], id);
  };
  const toggle = (i: number) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    remember(next, option);
  };

  return (
    <div className="plan">
      <p className="plan-outcome">
        <Icon name="spark" size={18} /> {plan.outcome}
      </p>

      {plan.question && (
        <fieldset className="plan-q">
          <legend>{plan.question.text}</legend>
          <div className="seg" role="radiogroup">
            {options.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={option === o.id} onClick={() => choose(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {tool && (
        <p className="plan-tool">
          <span className="muted small">הכלי במסלול:</span>{" "}
          <Link href={`/topics/${tool.slug}`}>
            <bdi>{tool.name}</bdi>
          </Link>
          <span className="muted small"> · {tool.start_line}</span>
        </p>
      )}
      {tool?.data_notice && (
        <p className="data-notice small" role="note">
          <Icon name="shield" size={16} /> <strong>נשלח אל <bdi>{tool.data_notice.service}</bdi>:</strong> {tool.data_notice.sends}.
        </p>
      )}

      <p className="plan-progress" aria-live="polite">
        <span className="plan-bar" style={{ "--p": `${Math.round((done.filter((i) => i < steps.length).length / steps.length) * 100)}%` } as React.CSSProperties} aria-hidden="true" />
        {finished ? "סיימתם את כל השלבים" : `${done.filter((i) => i < steps.length).length} מתוך ${steps.length} שלבים`}
      </p>

      <ol className="plan-steps">
        {steps.map((s, i) => (
          <li key={`${option}-${i}`} id={`step-${i + 1}`} className={done.includes(i) ? "is-done" : undefined}>
            <label className="plan-check">
              <input type="checkbox" checked={done.includes(i)} onChange={() => toggle(i)} aria-label={`סמנו ששלב ${i + 1} בוצע`} />
              <span className="plan-num" aria-hidden="true">
                {i + 1}
              </span>
            </label>
            <div className="plan-body">
              <strong>{s.title}</strong>
              {s.detail && <p className="muted">{s.detail}</p>}
              <StepAction step={s} fallback={tool} tools={tools} />
            </div>
          </li>
        ))}
      </ol>

      <p className={finished ? "plan-done is-finished" : "plan-done"}>
        <Icon name="check" size={18} /> <strong>סיימתם כש:</strong> {plan.done_when}
      </p>

      {others.length > 0 && (
        <details className="plan-others">
          <summary>כלים אחרים למשימה ({others.length})</summary>
          <ul>
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={`/topics/${o.slug}`}>
                  <bdi>{o.tool!.name}</bdi>
                </Link>
                <span className="muted small"> · {o.why}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function StepAction({ step, fallback, tools }: { step: PlanStep; fallback: ToolLite | null; tools: ToolLite[] }) {
  const a = step.action;
  if (!a) return null;
  if (a.kind === "copy")
    return (
      <div className="plan-action">
        <CopyButton text={a.text} label={a.label ?? "העתק פרומפט"} className="btn btn-ghost btn-sm" />
      </div>
    );
  const t = (a.slug ? tools.find((x) => x.slug === a.slug) : null) ?? fallback;
  if (!t) return null;
  return (
    <div className="plan-action">
      {a.kind === "tool" ? (
        <ToolAction tool={t} record={false} />
      ) : (
        <Link href={`/topics/${t.slug}#quickstart`} className="btn btn-ghost btn-sm">
          <Icon name="play" size={16} /> התחלה מהירה: <bdi>{t.name}</bdi>
        </Link>
      )}
    </div>
  );
}
