/** @jest-environment node */
import { describe, it, expect } from '@jest/globals'
import { newDb } from 'pg-mem'
import { MIGRATIONS, runMigrations } from '../migrations'
import type { PoolLike } from '../postgres'

function createPool(): PoolLike {
  const { Pool } = newDb({ noAstCoverageCheck: true }).adapters.createPg()
  return new Pool() as unknown as PoolLike
}

describe('runMigrations', () => {
  it('applies every migration once and records it', async () => {
    const pool = createPool()
    expect(await runMigrations(pool)).toEqual(MIGRATIONS.map((m) => m.version))

    const { rows } = await pool.query<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version'
    )
    expect(rows.map((r) => Number(r.version))).toEqual(MIGRATIONS.map((m) => m.version))
    await expect(pool.query('SELECT slug FROM artists')).resolves.toBeDefined()
  })

  it('is a no-op on an already migrated database', async () => {
    const pool = createPool()
    await runMigrations(pool)
    expect(await runMigrations(pool)).toEqual([])
  })

  it('rejects auth tokens with an unknown purpose', async () => {
    const pool = createPool()
    await runMigrations(pool)
    await pool.query("INSERT INTO users (id, email) VALUES ('00000000-0000-4000-8000-000000000001', 'a@b.co')")
    await expect(
      pool.query(
        "INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES ('h', '00000000-0000-4000-8000-000000000001', 'other', now())"
      )
    ).rejects.toThrow()
  })
})
