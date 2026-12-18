import { Pool, type PoolClient, type QueryResultRow } from 'pg'

/** The subset of a pg Pool or PoolClient the stores use; pg-mem pools satisfy it in tests. */
export interface Db {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<{ rows: R[]; rowCount: number | null }>
}

export type PoolLike = Db & { connect(): Promise<PoolClient> }

let pool: PoolLike | null = null

/** Returns the shared connection pool, created from DATABASE_URL on first use. */
export function getDb(): PoolLike {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('Missing required environment variable: DATABASE_URL')
  }
  pool = new Pool({ connectionString, max: 5 })
  return pool
}

/** Replaces the shared pool (tests pass a pg-mem pool; null resets it). */
export function setDbForTests(next: PoolLike | null): void {
  pool = next
}

/** Runs `fn` inside a transaction on a dedicated connection, rolling back on error. */
export async function withTransaction<T>(fn: (client: Db) => Promise<T>): Promise<T> {
  const client = await getDb().connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

/** True when a pg error is a unique-constraint violation. */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === '23505'
}
