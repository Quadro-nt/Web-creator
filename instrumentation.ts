/**
 * Runs once when the server starts. With the Postgres backend it applies pending
 * schema migrations before serving; if they fail the server does not start.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { getStorageBackend } = await import('./lib/db/backend')
  if (getStorageBackend() !== 'postgres') return
  const { runMigrations } = await import('./lib/db/migrations')
  const applied = await runMigrations()
  if (applied.length > 0) {
    console.log(`[db] applied migrations: ${applied.join(', ')}`)
  }
}
