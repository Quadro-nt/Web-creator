import { isSafeArtistSlug } from '@/lib/auth/verify-api-request'
import { getDb, type Db } from '@/lib/db/postgres'
import { WorksFileSchema, type Artwork } from '@/lib/schemas/works.schema'
import type { WorksRepository } from './repository'

/** Creates a WorksRepository backed by the Postgres `works` table. */
export function createPostgresWorksAdapter(db?: Db): WorksRepository {
  const resolve = (): Db => db ?? getDb()

  async function getWorks(artistSlug: string): Promise<Artwork[]> {
    if (!isSafeArtistSlug(artistSlug)) return []
    const { rows } = await resolve().query<{ items: unknown }>(
      'SELECT items FROM works WHERE artist_slug = $1',
      [artistSlug]
    )
    if (!rows[0]) return []
    return WorksFileSchema.parse({ artistSlug, works: rows[0].items }).works
  }

  return {
    getWorks,

    async getWork(artistSlug: string, workSlug: string): Promise<Artwork | null> {
      const works = await getWorks(artistSlug)
      return works.find((work) => work.slug === workSlug) ?? null
    },

    async saveWorks(artistSlug: string, works: Artwork[]): Promise<void> {
      if (!isSafeArtistSlug(artistSlug)) {
        throw new Error('Slug de artista inválido')
      }
      const validated = WorksFileSchema.parse({ artistSlug, works })
      await resolve().query(
        `INSERT INTO works (artist_slug, items, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (artist_slug) DO UPDATE SET items = EXCLUDED.items, updated_at = now()`,
        [artistSlug, JSON.stringify(validated.works)]
      )
    },
  }
}
