export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const USER_AGENT = "AISignalBot/1.0 (+https://github.com/NethanelCohen/ai-signal)";

export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
  }
}

export function isTransient(err: unknown): boolean {
  if (err instanceof HttpError) return err.status === 429 || err.status >= 500;
  return true; // network errors, timeouts
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with timeout and bounded retries for transient failures (network, 429, 5xx). */
export async function fetchWithRetry(
  fetchFn: FetchLike,
  url: string,
  opts: { timeoutMs?: number; retries?: number; headers?: Record<string, string>; backoffMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 15_000, retries = 2, headers = {}, backoffMs = 500 } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchFn(url, {
        headers: { "user-agent": USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
      });
      if (res.status === 304) return res;
      if (!res.ok) throw new HttpError(res.status, url);
      return res;
    } catch (err) {
      lastErr = err;
      if (!isTransient(err) || attempt === retries) break;
      await sleep(backoffMs * 2 ** attempt);
    }
  }
  throw lastErr;
}

export type LinkCheck = {
  ok: boolean;
  status: number | null;
  /** true when failure may resolve itself (timeouts, 5xx) */
  retryable: boolean;
  note?: string;
};

/**
 * Link availability policy:
 *  - 2xx/3xx: available
 *  - 401/403/429: the page exists but blocks bots; accepted (the approved feed/doc is the evidence)
 *  - 404/410: missing → hold
 *  - 5xx / network / timeout: hold, retry on a later run
 */
export async function checkLink(fetchFn: FetchLike, url: string, timeoutMs = 10_000): Promise<LinkCheck> {
  const attempt = async (method: "HEAD" | "GET") =>
    fetchFn(url, {
      method,
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
  try {
    let res = await attempt("HEAD");
    // Some servers answer HEAD with 404/405/5xx while GET works: confirm any HEAD failure with a real GET.
    if (res.status >= 400 && ![401, 403, 429].includes(res.status)) res = await attempt("GET");
    const s = res.status;
    if (s < 400) return { ok: true, status: s, retryable: false };
    if ([401, 403, 429].includes(s)) return { ok: true, status: s, retryable: false, note: "bot-protected" };
    if (s === 404 || s === 410) return { ok: false, status: s, retryable: true, note: "not found" };
    return { ok: false, status: s, retryable: true };
  } catch (err) {
    return { ok: false, status: null, retryable: true, note: err instanceof Error ? err.message : String(err) };
  }
}
