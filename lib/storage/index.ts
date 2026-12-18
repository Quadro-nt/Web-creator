import type { SiteConfig } from '../schemas/site-config.schema'
import { getStorageBackend } from '../db/backend'
import { createFileAdapter } from './file-adapter'
import { createPostgresStorageAdapter } from './postgres-adapter'

export type { SiteConfig }

export interface StorageAdapter {
  getPublished(slug: string): Promise<SiteConfig | null>
  getDraft(slug: string): Promise<SiteConfig | null>
  saveDraft(slug: string, config: SiteConfig): Promise<void>
  discardDraft(slug: string): Promise<void>
  publish(slug: string): Promise<void>
}

export { createFileAdapter, createPostgresStorageAdapter }

/** Returns the active StorageAdapter based on STORAGE_BACKEND ('postgres' or 'file'). */
export function getStorageAdapter(): StorageAdapter {
  return getStorageBackend() === 'postgres'
    ? createPostgresStorageAdapter()
    : createFileAdapter()
}
