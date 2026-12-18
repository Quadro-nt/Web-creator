export type StorageBackend = 'file' | 'postgres'

/**
 * Returns the active storage backend. `postgres` (production) keeps every store in
 * PostgreSQL and uploads on disk; `file` (the default, used by dev, Jest and Playwright)
 * keeps them as JSON files under data/. Any other value is a configuration error.
 */
export function getStorageBackend(): StorageBackend {
  const raw = (process.env.STORAGE_BACKEND ?? '').trim().toLowerCase()
  if (raw === '' || raw === 'file') return 'file'
  if (raw === 'postgres') return 'postgres'
  throw new Error(`Unsupported STORAGE_BACKEND "${raw}": use "postgres" or "file".`)
}
