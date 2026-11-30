-- Multi-sitio: 1 user puede tener N artistas.
-- Idempotent migration for production Supabase Postgres.
-- Rollback (requires <= 1 site per user):
--   DROP INDEX IF EXISTS artists_owner_user_id_idx;
--   ALTER TABLE artists ADD CONSTRAINT artists_owner_user_id_key UNIQUE (owner_user_id);

ALTER TABLE artists DROP CONSTRAINT IF EXISTS artists_owner_user_id_key;
CREATE INDEX IF NOT EXISTS artists_owner_user_id_idx ON artists(owner_user_id);
