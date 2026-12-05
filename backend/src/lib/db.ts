import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { env } from "./env";

// One pool per server process (survives Next.js dev hot reloads).
const globalForPool = globalThis as unknown as { __alenPool?: Pool };

export const pool: Pool =
  globalForPool.__alenPool ??
  new Pool({
    connectionString: env.databaseUrl,
    max: 5,
    ssl: env.databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
  });

if (process.env.NODE_ENV !== "production") globalForPool.__alenPool = pool;

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await pool.query<T>(text, params);
  return res.rows;
}

export async function q1<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

export async function audit(actorId: string | null, action: string, target?: string, detail?: unknown) {
  await q("insert into audit_log (actor_id, action, target, detail) values ($1,$2,$3,$4)", [
    actorId,
    action,
    target ?? null,
    detail === undefined ? null : JSON.stringify(detail),
  ]);
}
