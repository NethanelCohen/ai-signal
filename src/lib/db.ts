import postgres from "postgres";

/**
 * Database access.
 *
 * - `getSql()` is the owner connection used by the pipeline and scripts (server only).
 * - `readOnly()` runs queries inside a transaction as role `ais_public`, so Postgres RLS
 *   limits the website to published content even though it shares the connection string.
 *
 * Connection string precedence: DATABASE_URL, then POSTGRES_URL (set by the Vercel ⇄ Supabase
 * integration). Transaction poolers (Supabase port 6543) need prepared statements off.
 */
type Sql = postgres.Sql<Record<string, unknown>>;

const globalForDb = globalThis as unknown as { __aisSql?: Sql };

export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

export function isDbConfigured(): boolean {
  return Boolean(databaseUrl());
}

export function getSql(): Sql {
  if (globalForDb.__aisSql) return globalForDb.__aisSql;
  const url = databaseUrl();
  if (!url) throw new DbNotConfiguredError();
  const sql = postgres(url, {
    prepare: false,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
    ssl: /localhost|127\.0\.0\.1/.test(url) || process.env.DB_SSL === "disable" ? false : "require",
  });
  globalForDb.__aisSql = sql;
  return sql;
}

export async function closeSql(): Promise<void> {
  if (globalForDb.__aisSql) {
    await globalForDb.__aisSql.end({ timeout: 5 });
    globalForDb.__aisSql = undefined;
  }
}

export class DbNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured");
    this.name = "DbNotConfiguredError";
  }
}

export type TxSql = postgres.TransactionSql<Record<string, unknown>>;

/** Run read queries as the RLS-restricted public role. */
export async function readOnly<T>(fn: (sql: TxSql) => Promise<T>): Promise<T> {
  const sql = getSql();
  const result = await sql.begin(async (tx) => {
    await tx`set local role ais_public`;
    await tx`set local transaction read only`;
    return fn(tx);
  });
  return result as T;
}
