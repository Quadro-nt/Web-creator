import { SiteConfigSchema, normalizeSiteConfig, type SiteConfig } from '@/lib/schemas/site-config.schema'
import { ArtworkSchema, type Artwork } from '@/lib/schemas/works.schema'
import { z } from 'zod'
// Bundled statically (not read from disk) so the showcase demos also work inside the
// standalone Docker image, which does not ship the data/ folder.
import lunaVegaConfig from './seeds/luna-vega/config.json'
import lunaVegaWorks from './seeds/luna-vega/works.json'
import marcoTorresConfig from './seeds/marco-torres/config.json'
import marcoTorresWorks from './seeds/marco-torres/works.json'
import sofiaRiosConfig from './seeds/sofia-rios/config.json'
import sofiaRiosWorks from './seeds/sofia-rios/works.json'

const DEMO_SEEDS: Record<string, { config: unknown; works: unknown }> = {
  'luna-vega': { config: lunaVegaConfig, works: lunaVegaWorks },
  'marco-torres': { config: marcoTorresConfig, works: marcoTorresWorks },
  'sofia-rios': { config: sofiaRiosConfig, works: sofiaRiosWorks },
}

export const DEMO_SHOWCASE_SLUGS = new Set(Object.keys(DEMO_SEEDS))

export function isShowcaseDemoSlug(slug: string): boolean {
  return DEMO_SHOWCASE_SLUGS.has(slug)
}

/**
 * Built-in showcase demo SiteConfig, used when a demo slug has not been populated in
 * Postgres yet, preventing 404s on the landing page demos.
 */
export async function getShowcaseDemoConfig(slug: string): Promise<SiteConfig | null> {
  const seed = DEMO_SEEDS[slug]
  if (!seed) return null
  const parsed = SiteConfigSchema.safeParse(normalizeSiteConfig(seed.config))
  return parsed.success ? parsed.data : null
}

/** Built-in showcase demo artworks. */
export async function getShowcaseDemoWorks(slug: string): Promise<Artwork[]> {
  const seed = DEMO_SEEDS[slug]
  if (!seed) return []
  const raw = seed.works
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { works?: unknown }).works)
      ? (raw as { works: unknown[] }).works
      : []
  const parsed = z.array(ArtworkSchema).safeParse(list)
  return parsed.success ? parsed.data : []
}
