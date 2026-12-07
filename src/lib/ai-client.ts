/**
 * Browser-only: calls the user's own AI provider with the user's own API key.
 * The key lives in sessionStorage (or localStorage when the user asks to remember it on this device)
 * and is sent ONLY to the provider's API, never to AI Signal's server.
 */
import { extractJson, parseGeneratedPlan, planJsonSchema, systemPrompt, type GeneratedPlan } from "./ai-plan";
import type { ToolLite } from "./tools";

export type Provider = "anthropic" | "openai";
export type AiConn = { provider: Provider; key: string; model: string; remember: boolean };

export const PROVIDERS: Record<Provider, { label: string; keysUrl: string; billingUrl: string; prefix: string; models: { id: string; label: string }[] }> = {
  anthropic: {
    label: "Claude",
    keysUrl: "https://console.anthropic.com/settings/keys",
    billingUrl: "https://console.anthropic.com/settings/billing",
    prefix: "sk-ant-",
    models: [
      { id: "claude-sonnet-5-5", label: "Sonnet 5.5 · מאוזן" },
      { id: "claude-haiku-5-5", label: "Haiku 5.5 · מהיר וזול" },
      { id: "claude-opus-5-5", label: "Opus 5.5 · הכי יסודי" },
    ],
  },
  openai: {
    label: "ChatGPT (OpenAI)",
    keysUrl: "https://platform.openai.com/api-keys",
    billingUrl: "https://platform.openai.com/settings/organization/billing",
    prefix: "sk-",
    models: [], // read from the user's account (GET /v1/models), so ids are always current
  },
};

const STORE = "ais:ai:v1";
const EVENT = "ais:ai";

function parseConn(raw: string | null): AiConn | null {
  try {
    const v = JSON.parse(raw ?? "null");
    if (v && (v.provider === "anthropic" || v.provider === "openai") && typeof v.key === "string" && v.key && typeof v.model === "string")
      return { provider: v.provider, key: v.key, model: v.model, remember: !!v.remember };
  } catch {
    /* ignore */
  }
  return null;
}

let snap: { raw: string | null; conn: AiConn | null } = { raw: null, conn: null };
export function readConn(): AiConn | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORE) ?? window.localStorage.getItem(STORE);
  } catch {
    /* storage disabled */
  }
  if (raw !== snap.raw) snap = { raw, conn: parseConn(raw) };
  return snap.conn;
}
export function subscribeConn(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
export function saveConn(c: AiConn) {
  const raw = JSON.stringify(c);
  try {
    window.sessionStorage.setItem(STORE, raw);
    if (c.remember) window.localStorage.setItem(STORE, raw);
    else window.localStorage.removeItem(STORE);
  } catch {
    /* storage disabled: works for this page only */
  }
  window.dispatchEvent(new Event(EVENT));
}
export function forgetConn() {
  try {
    window.sessionStorage.removeItem(STORE);
    window.localStorage.removeItem(STORE);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export class AiError extends Error {
  constructor(
    public code: "auth" | "credit" | "rate" | "model" | "refusal" | "truncated" | "invalid" | "network" | "other",
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<AiError["code"], string> = {
  auth: "המפתח לא התקבל אצל הספק. בדקו שהעתקתם אותו במלואו ושהוא פעיל.",
  credit: "אין מספיק קרדיט בחשבון ה־API. אפשר להוסיף יתרה במסך החיוב של הספק.",
  rate: "הספק ביקש להאט. נסו שוב בעוד דקה.",
  model: "המודל שנבחר לא זמין בחשבון שלכם. בחרו מודל אחר.",
  refusal: "המודל סירב לבנות תוכנית לבקשה הזו. נסו לנסח אותה אחרת.",
  truncated: "התשובה נקטעה. נסו שוב, או בחרו מודל אחר.",
  invalid: "התשובה שהתקבלה לא הייתה תוכנית תקינה. נסו שוב.",
  network: "לא הצלחנו להגיע לספק. בדקו את החיבור לאינטרנט ונסו שוב.",
  other: "משהו השתבש אצל הספק. נסו שוב.",
};
export const errorText = (e: unknown) => (e instanceof AiError ? MESSAGES[e.code] : MESSAGES.other);

function fromStatus(status: number, body: string): AiError {
  if (status === 401 || status === 403) return new AiError("auth", body);
  if (status === 429 && /quota|billing|insufficient/i.test(body)) return new AiError("credit", body);
  if (status === 429) return new AiError("rate", body);
  if (/credit balance|insufficient_quota|billing/i.test(body)) return new AiError("credit", body);
  if (status === 404 || /model/i.test(body)) return new AiError("model", body);
  return new AiError("other", body);
}

function userMessage(idea: string) {
  return `הרעיון שלי:\n<idea>\n${idea}\n</idea>\nבנה לי תוכנית עבודה לפי הכללים.`;
}

async function viaAnthropic(c: AiConn, idea: string, tools: ToolLite[], signal?: AbortSignal): Promise<unknown> {
  const { default: Anthropic, APIError, APIConnectionError, APIUserAbortError } = await import("@anthropic-ai/sdk");
  // Browser use is intentional: it is the user's own key, sent only to api.anthropic.com.
  const client = new Anthropic({ apiKey: c.key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  try {
    const msg = await client.messages.create(
      {
        model: c.model,
        max_tokens: 12000,
        system: systemPrompt(tools),
        messages: [{ role: "user", content: userMessage(idea) }],
        output_config: { effort: "medium", format: { type: "json_schema", schema: planJsonSchema(tools.map((t) => t.slug)) } },
      },
      { signal },
    );
    if (msg.stop_reason === "refusal") throw new AiError("refusal", "refusal");
    if (msg.stop_reason === "max_tokens") throw new AiError("truncated", "max_tokens");
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return extractJson(text);
  } catch (e) {
    if (e instanceof AiError || e instanceof APIUserAbortError) throw e;
    if (e instanceof APIConnectionError) throw new AiError("network", String(e));
    if (e instanceof APIError) throw fromStatus(e.status ?? 0, e.message);
    if (e instanceof SyntaxError || (e instanceof Error && e.message === "no json")) throw new AiError("invalid", String(e));
    throw e;
  }
}

/** Checks the key with a free call (model list). Returns the models usable for plans. */
export async function checkKey(provider: Provider, key: string): Promise<string[]> {
  if (provider === "openai") return listOpenAiModels(key);
  const { default: Anthropic, APIError, APIConnectionError } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  try {
    const ids: string[] = [];
    for await (const m of client.models.list({ limit: 100 })) ids.push(m.id);
    return ids;
  } catch (e) {
    if (e instanceof APIConnectionError) throw new AiError("network", String(e));
    if (e instanceof APIError) throw fromStatus(e.status ?? 0, e.message);
    throw e;
  }
}

async function openaiFetch(c: Pick<AiConn, "key">, path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(`https://api.openai.com/v1/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${c.key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
      referrerPolicy: "no-referrer",
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AiError("network", String(e));
  }
  if (!res.ok) throw fromStatus(res.status, await res.text().catch(() => ""));
  return res.json();
}

/** Text models available to this OpenAI key, best default first. */
export async function listOpenAiModels(key: string): Promise<string[]> {
  const data = (await openaiFetch({ key }, "models")) as { data?: { id: string }[] };
  const ids = (data.data ?? [])
    .map((m) => m.id)
    .filter((id) => /^(gpt-|o\d)/.test(id) && !/(audio|realtime|tts|transcribe|image|search|instruct|embedding|moderation|codex)/.test(id) && !/\d{4}-\d{2}-\d{2}/.test(id));
  const rank = (id: string) => (/sol|mini/.test(id) ? 0 : /luna|nano/.test(id) ? 1 : 2);
  return [...new Set(ids)].sort((a, b) => rank(a) - rank(b) || b.localeCompare(a));
}

async function viaOpenAi(c: AiConn, idea: string, tools: ToolLite[], signal?: AbortSignal): Promise<unknown> {
  const body = {
    model: c.model,
    store: false,
    max_output_tokens: 12000,
    input: [
      { role: "system", content: systemPrompt(tools) },
      { role: "user", content: userMessage(idea) },
    ],
    text: { format: { type: "json_schema", name: "ai_signal_plan", strict: true, schema: planJsonSchema(tools.map((t) => t.slug)) } },
  };
  const r = (await openaiFetch(c, "responses", { method: "POST", body: JSON.stringify(body), signal })) as {
    status?: string;
    incomplete_details?: { reason?: string } | null;
    output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
  };
  if (r.status === "incomplete") throw new AiError("truncated", r.incomplete_details?.reason ?? "incomplete");
  const parts = (r.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? []);
  if (parts.some((p) => p.type === "refusal")) throw new AiError("refusal", "refusal");
  const text = parts.flatMap((p) => (p.type === "output_text" && p.text ? [p.text] : [])).join("");
  try {
    return extractJson(text);
  } catch (e) {
    throw new AiError("invalid", String(e));
  }
}

/** Builds a personal plan for `idea` with the user's own provider. Throws AiError. */
export async function generatePlan(c: AiConn, idea: string, tools: ToolLite[], signal?: AbortSignal): Promise<GeneratedPlan> {
  const raw = c.provider === "anthropic" ? await viaAnthropic(c, idea, tools, signal) : await viaOpenAi(c, idea, tools, signal);
  const parsed = parseGeneratedPlan(raw, tools.map((t) => t.slug));
  if (!parsed.success) throw new AiError("invalid", parsed.error.message);
  return parsed.data;
}

// ---- saved personal plans (this browser only)
export type SavedIdea = { id: string; at: number; provider: Provider; idea: string; plan: GeneratedPlan };
const IDEAS = "ais:ideas:v1";
const IDEAS_EVENT = "ais:ideas";
let ideasSnap: { raw: string | null; list: SavedIdea[] } = { raw: null, list: [] };

export function readIdeas(): SavedIdea[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(IDEAS);
  } catch {
    /* ignore */
  }
  if (raw !== ideasSnap.raw) {
    let list: SavedIdea[] = [];
    try {
      const v = JSON.parse(raw ?? "[]");
      if (Array.isArray(v)) list = v.filter((x) => x && typeof x.id === "string" && /^[a-z0-9]{6,16}$/.test(x.id) && x.plan && typeof x.idea === "string");
    } catch {
      /* ignore */
    }
    ideasSnap = { raw, list };
  }
  return ideasSnap.list;
}
export function subscribeIdeas(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === IDEAS && cb();
  window.addEventListener(IDEAS_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(IDEAS_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}
function writeIdeas(list: SavedIdea[]) {
  try {
    window.localStorage.setItem(IDEAS, JSON.stringify(list.slice(0, 10)));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(IDEAS_EVENT));
}
export function addIdea(s: Omit<SavedIdea, "at">) {
  writeIdeas([{ ...s, at: Date.now() }, ...readIdeas().filter((x) => x.id !== s.id)]);
}
export function removeIdea(id: string) {
  writeIdeas(readIdeas().filter((x) => x.id !== id));
  try {
    window.localStorage.removeItem(`ais:plan:idea-${id}`);
  } catch {
    /* ignore */
  }
}
export function newIdeaId() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
}

export { IDEA_DRAFT_KEY as DRAFT_KEY } from "./tools";
