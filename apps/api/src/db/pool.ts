import { Pool, type PoolClient } from "pg";

export interface Queryable {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}

export interface DbPoolLike extends Queryable {
  connect(): Promise<PoolClient & { release(): void }>;
  end(): Promise<void>;
}

export function createPgPool(databaseUrl: string): Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
}

export async function verifyDatabaseConnection(pool: Queryable): Promise<boolean> {
  try {
    await pool.query("SELECT 1 AS ok");
    return true;
  } catch {
    return false;
  }
}
