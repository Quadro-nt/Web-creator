import { isSafeArtistSlug } from '@/lib/auth/verify-api-request'
import { getDb, type Db } from '@/lib/db/postgres'
import { normalizeSiteConfig } from '@/lib/schemas/site-config.schema'
import type { SiteConfig, StorageAdapter } from './index'

type ConfigColumn = 'config_published' | 'config_draft'

function assertSafeSlug(slug: string): void {
  if (!isSafeArtistSlug(slug)) {
    throw new Error('Slug de artista inválido')
  }
}

async function readConfigColumn(db: Db, slug: string, column: ConfigColumn): Promise<SiteConfig | null> {
  const { rows } = await db.query<Record<ConfigColumn, SiteConfig | null>>(
    `SELECT ${column} FROM artists WHERE slug = $1`,
    [slug]
  )
  const raw = rows[0]?.[column]
  if (!raw) return null
  return normalizeSiteConfig(raw) as SiteConfig
}

/** Creates a StorageAdapter backed by the Postgres `artists` table. */
export function createPostgresStorageAdapter(db?: Db): StorageAdapter {
  const resolve = (): Db => db ?? getDb()

  return {
    async getPublished(slug: string): Promise<SiteConfig | null> {
      if (!isSafeArtistSlug(slug)) return null
      return readConfigColumn(resolve(), slug, 'config_published')
    },

    async getDraft(slug: string): Promise<SiteConfig | null> {
      if (!isSafeArtistSlug(slug)) return null
      return readConfigColumn(resolve(), slug, 'config_draft')
    },

    async saveDraft(slug: string, config: SiteConfig): Promise<void> {
      assertSafeSlug(slug)
      await resolve().query(
        'UPDATE artists SET config_draft = $2, updated_at = now() WHERE slug = $1',
        [slug, JSON.stringify(config)]
      )
    },

    async discardDraft(slug: string): Promise<void> {
      assertSafeSlug(slug)
      await resolve().query(
        'UPDATE artists SET config_draft = NULL, updated_at = now() WHERE slug = $1',
        [slug]
      )
    },

    async publish(slug: string): Promise<void> {
      assertSafeSlug(slug)
      const { rowCount } = await resolve().query(
        `UPDATE artists SET config_published = config_draft, config_draft = NULL, updated_at = now()
         WHERE slug = $1 AND config_draft IS NOT NULL`,
        [slug]
      )
      if (!rowCount) {
        throw new Error('No hay borrador para publicar')
      }
    },
  }
}
