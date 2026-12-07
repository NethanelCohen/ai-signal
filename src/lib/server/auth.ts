import { timingSafeEqual } from "node:crypto";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Bearer-token check against one or more server-side secrets. Missing secrets never match. */
export function isAuthorized(req: Request, ...secretNames: string[]): boolean {
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  if (!m) return false;
  return secretNames.some((name) => {
    const secret = process.env[name];
    return Boolean(secret && secret.length >= 16 && safeEqual(m[1].trim(), secret));
  });
}
