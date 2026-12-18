import { Pool } from 'pg'
import { newDb } from 'pg-mem'
import { runMigrations } from './migrations'
import type { PoolLike } from './postgres'

let realPool: Pool | null = null

/**
 * Returns an empty database with every migration applied. By default it is an in-memory
 * pg-mem instance; with TEST_DATABASE_URL set it wipes and reuses that real Postgres
 * (a throwaway one: the public schema is dropped on every call).
 */
export async function createMigratedTestDb(): Promise<PoolLike> {
  const url = process.env.TEST_DATABASE_URL
  if (url) {
    realPool ??= new Pool({ connectionString: url, max: 3 })
    await realPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
    await runMigrations(realPool)
    return realPool
  }
  const { Pool: MemPool } = newDb({ noAstCoverageCheck: true }).adapters.createPg()
  const pool = new MemPool() as unknown as PoolLike
  await runMigrations(pool)
  return pool
}

/** Closes the real Postgres pool, if one was opened. */
export async function closeTestDb(): Promise<void> {
  await realPool?.end()
  realPool = null
}
