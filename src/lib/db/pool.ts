import { Pool, types } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __workOsPgPool: Pool | undefined;
}

// PostgreSQL timestamptz has microsecond precision, but node-postgres parses it
// into a JS Date that only holds milliseconds. Keep the exact database text so
// an optimistic `updated_at` filter can compare the value that was read.
const timestampText = new WeakMap<Date, string>();
const defaultTimestamptzParser = types.getTypeParser(1184) as (value: string) => unknown;

types.setTypeParser(1184, (value: string) => {
  const parsed = defaultTimestamptzParser(value);
  // Keep pg's Infinity handling; normal timestamps become a Date that also
  // remembers the exact text it came from.
  if (parsed instanceof Date && Number.isFinite(parsed.getTime())) timestampText.set(parsed, value);
  return parsed;
});

/** The original PostgreSQL text for a timestamptz Date, when available. A Date
 * built anywhere else (or a non-timestamp value) returns undefined. */
export function pgTimestampText(value: unknown): string | undefined {
  return value instanceof Date ? timestampText.get(value) : undefined;
}

export function getPool(): Pool {
  if (!globalThis.__workOsPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }
    globalThis.__workOsPgPool = new Pool({
      connectionString,
      // Background mirror syncs share this pool with interactive reads; a
      // modest ceiling plus timeouts keeps a runaway sync from starving the UI.
      max: Number(process.env.WORK_OS_DB_POOL_MAX ?? 16),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: Number(process.env.WORK_OS_DB_STATEMENT_TIMEOUT_MS ?? 30_000),
      query_timeout: Number(process.env.WORK_OS_DB_STATEMENT_TIMEOUT_MS ?? 30_000),
    });
  }
  return globalThis.__workOsPgPool;
}
