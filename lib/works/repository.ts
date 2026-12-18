import type { Artwork } from '@/lib/schemas/works.schema'
import { getStorageBackend } from '@/lib/db/backend'
import { createFileWorksAdapter } from './file-adapter'
import { createPostgresWorksAdapter } from './postgres-adapter'

export interface WorksRepository {
  getWorks(artistSlug: string): Promise<Artwork[]>
  getWork(artistSlug: string, workSlug: string): Promise<Artwork | null>
  saveWorks(artistSlug: string, works: Artwork[]): Promise<void>
}

export { createFileWorksAdapter, createPostgresWorksAdapter }

/** Returns the active WorksRepository based on STORAGE_BACKEND ('postgres' or 'file'). */
export function getWorksRepository(): WorksRepository {
  return getStorageBackend() === 'postgres'
    ? createPostgresWorksAdapter()
    : createFileWorksAdapter()
}
