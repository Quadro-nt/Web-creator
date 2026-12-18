import { getDb, type PoolLike } from './postgres'

/**
 * Versioned schema. Each migration runs once, in order, inside its own transaction,
 * and is recorded in schema_migrations. Never edit a migration that has shipped:
 * add a new one.
 */
export const MIGRATIONS: ReadonlyArray<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL UNIQUE,
        password_hash text,
        email_verified_at timestamptz,
        session_version integer NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE auth_tokens (
        token_hash text PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX auth_tokens_user_id_idx ON auth_tokens(user_id);

      CREATE TABLE artists (
        slug text PRIMARY KEY,
        token_hash text NOT NULL,
        owner_user_id uuid REFERENCES users(id),
        owner_email text,
        display_name text,
        config_published jsonb NOT NULL,
        config_draft jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX artists_owner_user_id_idx ON artists(owner_user_id);

      CREATE TABLE works (
        artist_slug text PRIMARY KEY REFERENCES artists(slug) ON DELETE CASCADE,
        items jsonb NOT NULL DEFAULT '[]'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE newsletter_subscribers (
        id bigserial PRIMARY KEY,
        artist_slug text NOT NULL REFERENCES artists(slug) ON DELETE CASCADE,
        email text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (artist_slug, email)
      );

      CREATE TABLE ai_daily_usage (
        artist_slug text NOT NULL REFERENCES artists(slug) ON DELETE CASCADE,
        usage_date date NOT NULL,
        count integer NOT NULL DEFAULT 0,
        PRIMARY KEY (artist_slug, usage_date)
      );

      CREATE TABLE ai_logs (
        id bigserial PRIMARY KEY,
        artist_slug text NOT NULL REFERENCES artists(slug) ON DELETE CASCADE,
        prompt text NOT NULL,
        applied boolean NOT NULL DEFAULT false,
        unsatisfied jsonb NOT NULL DEFAULT '[]'::jsonb,
        validation_error text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
]

/**
 * Applies pending migrations. Meant for a single app instance (the VPS runs one
 * container); two instances starting at once could race on the same version.
 */
export async function runMigrations(pool: PoolLike = getDb()): Promise<number[]> {
  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version integer PRIMARY KEY,
        name text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)
    const { rows } = await client.query<{ version: number }>('SELECT version FROM schema_migrations')
    const applied = new Set(rows.map((row) => Number(row.version)))
    const ran: number[] = []

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue
      await client.query('BEGIN')
      try {
        await client.query(migration.sql)
        await client.query('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [
          migration.version,
          migration.name,
        ])
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK')
        throw new Error(`Migration ${migration.version} (${migration.name}) failed: ${(err as Error).message}`)
      }
      ran.push(migration.version)
    }
    return ran
  } finally {
    client.release()
  }
}
