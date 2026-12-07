"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { IDEA_MAX, IDEA_MIN } from "@/lib/ai-plan";
import {
  DRAFT_KEY,
  PROVIDERS,
  addIdea,
  checkKey,
  errorText,
  forgetConn,
  generatePlan,
  newIdeaId,
  readConn,
  readIdeas,
  removeIdea,
  saveConn,
  subscribeConn,
  subscribeIdeas,
  type AiConn,
  type Provider,
} from "@/lib/ai-client";
import { searchTasks, type TaskLite, type ToolLite } from "@/lib/tools";

const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

/** Free-text idea -> personal plan built with the user's own Claude / OpenAI API key (browser only). */
export function IdeaPlanner({ tools, tasks }: { tools: ToolLite[]; tasks: TaskLite[] }) {
  const router = useRouter();
  const mounted = useMounted();
  const conn = useSyncExternalStore(subscribeConn, readConn, () => null);
  const ideas = useSyncExternalStore(subscribeIdeas, readIdeas, () => []);
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const d = window.sessionStorage.getItem(DRAFT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the draft typed on the dashboard
      if (d) setIdea(d.slice(0, IDEA_MAX));
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  const text = idea.trim();
  const ready = text.length >= IDEA_MIN;
  const ready_plans = text.length >= 2 ? searchTasks(text, tasks, 3) : [];

  const run = async () => {
    if (!conn || !ready || busy) return;
    setBusy(true);
    setError(null);
    abort.current = new AbortController();
    try {
      const plan = await generatePlan(conn, text, tools, abort.current.signal);
      const id = newIdeaId();
      addIdea({ id, provider: conn.provider, idea: text, plan });
      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      router.push(`/idea/${id}`);
    } catch (e) {
      if ((e as Error)?.name === "AbortError" || (e as Error)?.constructor?.name === "APIUserAbortError") return;
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="idea">
      <form
        className="idea-form"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label htmlFor="idea-text" className="idea-label">
          מה הרעיון או המשימה?
        </label>
        <textarea
          id="idea-text"
          rows={4}
          maxLength={IDEA_MAX}
          placeholder="למשל: אני רוצה להפוך 40 הקלטות של שיעורים לסיכומים מסודרים עם שאלות חזרה"
          value={idea}
          onChange={(e) => {
            setIdea(e.target.value);
            try {
              window.sessionStorage.setItem(DRAFT_KEY, e.target.value);
            } catch {
              /* ignore */
            }
          }}
        />

        {!mounted ? null : conn ? (
          <>
            <p className="data-notice small" role="note">
              <Icon name="shield" size={16} /> <strong>נשלח אל {conn.provider === "anthropic" ? "Anthropic" : "OpenAI"}:</strong> הטקסט שכתבתם ורשימת הכלים של
              האתר, עם המפתח שלכם. החיוב בחשבון ה־API שלכם, בדרך כלל כמה סנטים לתוכנית. האתר לא רואה את המפתח ולא שומר את הטקסט.
            </p>
            <div className="idea-actions">
              <button type="submit" className="btn btn-glow" disabled={!ready || busy} aria-describedby="idea-status">
                <Icon name="spark" size={18} /> {busy ? "בונה תוכנית…" : "בנה לי תוכנית"}
              </button>
              {busy && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                    abort.current?.abort();
                    setBusy(false);
                  }}>
                  ביטול
                </button>
              )}
            </div>
            <p id="idea-status" className="small muted" aria-live="polite">
              {busy ? "זה לוקח בדרך כלל 10–40 שניות." : !ready ? `כתבו לפחות ${IDEA_MIN} תווים.` : ""}
            </p>
            {error && (
              <p className="idea-error" role="alert">
                {error}
              </p>
            )}
          </>
        ) : null}
      </form>

      {mounted && <KeyPanel conn={conn} />}

      {ready_plans.length > 0 && (
        <section className="idea-ready" aria-labelledby="ready-h">
          <h2 id="ready-h">מסלולים מוכנים שמתאימים</h2>
          <ul className="ready-list">
            {ready_plans.map((t) => (
              <li key={t.id}>
                <Link href={`/do/${t.id}`}>{t.name}</Link>
                <span className="muted small"> · {t.description}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mounted && ideas.length > 0 && (
        <section className="idea-saved" aria-labelledby="saved-h">
          <h2 id="saved-h">התוכניות שלך</h2>
          <p className="small muted">נשמרות רק בדפדפן הזה.</p>
          <ul className="ready-list">
            {ideas.map((s) => (
              <li key={s.id}>
                <Link href={`/idea/${s.id}`}>{s.plan.title}</Link>
                <button type="button" className="link-btn small" onClick={() => removeIdea(s.id)} aria-label={`מחק את התוכנית ${s.plan.title}`}>
                  מחק
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Connect / disconnect the user's own API key. The key never leaves the browser except to the provider. */
function KeyPanel({ conn }: { conn: AiConn | null }) {
  const [provider, setProvider] = useState<Provider>(conn?.provider ?? "anthropic");
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [state, setState] = useState<"idle" | "checking" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const p = PROVIDERS[provider];

  if (conn) {
    const cp = PROVIDERS[conn.provider];
    const options = conn.provider === "anthropic" ? cp.models.map((m) => m.id) : [conn.model];
    return (
      <div className="key-panel is-connected">
        <p className="small">
          <Icon name="plug" size={16} /> מחובר ל־<bdi>{cp.label}</bdi> עם המפתח שלכם.{" "}
          <span className="muted">{conn.remember ? "נשמר במכשיר הזה." : "נשמר עד סגירת הלשונית."}</span>
        </p>
        <div className="key-row">
          {conn.provider === "anthropic" ? (
            <label className="small">
              מודל:{" "}
              <select value={conn.model} onChange={(e) => saveConn({ ...conn, model: e.target.value })}>
                {options.map((id) => (
                  <option key={id} value={id}>
                    {cp.models.find((m) => m.id === id)?.label ?? id}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="small muted">
              מודל: <bdi>{conn.model}</bdi>
            </span>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={forgetConn}>
            נתק ומחק את המפתח
          </button>
        </div>
      </div>
    );
  }

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const k = key.trim();
    if (!k) return;
    setState("checking");
    setMsg(null);
    try {
      const ids = await checkKey(provider, k);
      if (provider === "openai") {
        if (!ids.length) throw new Error("no models");
        if (!models) {
          setModels(ids);
          setState("idle");
          setMsg("המפתח תקין. בחרו מודל ולחצו שוב על חיבור.");
          return;
        }
      }
      const model = provider === "openai" ? (form.elements.namedItem("model") as HTMLSelectElement | null)?.value ?? ids[0] : p.models.find((m) => ids.includes(m.id))?.id ?? p.models[0].id;
      saveConn({ provider, key: k, model, remember });
      setKey("");
      setState("idle");
    } catch (err) {
      setState("error");
      setMsg(errorText(err));
    }
  };

  return (
    <form className="key-panel" onSubmit={connect} autoComplete="off">
      <h2 className="key-title">
        <Icon name="plug" size={18} /> חברו את ה־AI שלכם
      </h2>
      <p className="small muted">התוכנית נבנית עם מפתח ה־API שלכם. המפתח נשלח רק אל הספק ישירות מהדפדפן, ולא לשרת של האתר.</p>
      <div className="seg" role="radiogroup" aria-label="ספק">
        {(Object.keys(PROVIDERS) as Provider[]).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={provider === id}
            onClick={() => {
              setProvider(id);
              setModels(null);
              setMsg(null);
              setState("idle");
            }}
          >
            {PROVIDERS[id].label}
          </button>
        ))}
      </div>
      <label htmlFor="ai-key" className="small">
        מפתח API של {p.label}{" "}
        <a href={p.keysUrl} target="_blank" rel="noopener noreferrer">
          (איפה משיגים?)
        </a>
      </label>
      <input
        id="ai-key"
        type="password"
        inputMode="text"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        placeholder={`${p.prefix}…`}
        value={key}
        onChange={(e) => {
          setKey(e.target.value);
          setModels(null);
        }}
      />
      {provider === "openai" && models && (
        <label className="small">
          מודל:{" "}
          <select name="model" defaultValue={models[0]}>
            {models.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="small check-line">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> זכור את המפתח במכשיר הזה
      </label>
      <button type="submit" className="btn btn-glow btn-sm" disabled={!key.trim() || state === "checking"}>
        {state === "checking" ? "בודק את המפתח…" : "חבר"}
      </button>
      {msg && (
        <p className={state === "error" ? "idea-error" : "small"} role={state === "error" ? "alert" : "status"}>
          {msg}
        </p>
      )}
      <details className="small">
        <summary>מה חשוב לדעת</summary>
        <ul>
          <li>מנוי Claude Pro או ChatGPT Plus לא כולל API. החיוב על API נפרד, לפי שימוש, בחשבון הספק שלכם.</li>
          <li>
            הגדירו תקרת הוצאה בחשבון:{" "}
            <a href={p.billingUrl} target="_blank" rel="noopener noreferrer">
              מסך החיוב של {p.label}
            </a>
            .
          </li>
          <li>אל תשמרו מפתח במכשיר משותף. אפשר לנתק ולמחוק אותו בכל רגע.</li>
          <li>בלי מפתח אפשר להשתמש במסלולים המוכנים.</li>
        </ul>
      </details>
    </form>
  );
}
