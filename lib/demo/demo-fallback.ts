import { readFile } from 'fs/promises'
import path from 'path'
import { SiteConfigSchema, normalizeSiteConfig, type SiteConfig } from '@/lib/schemas/site-config.schema'
import { ArtworkSchema, type Artwork } from '@/lib/schemas/works.schema'
import { z } from 'zod'

export const DEMO_SHOWCASE_SLUGS = new Set(['luna-vega', 'marco-torres', 'sofia-rios'])

export function isShowcaseDemoSlug(slug: string): boolean {
  return DEMO_SHOWCASE_SLUGS.has(slug)
}

/**
 * Loads the built-in showcase demo SiteConfig from `data/demo-seed/<slug>/config.json`
 * when a demo slug has not been populated in Postgres yet, preventing 404s on landing demos.
 */
export async function getShowcaseDemoConfig(slug: string): Promise<SiteConfig | null> {
  if (!isShowcaseDemoSlug(slug)) return null
  try {
    const filePath = path.join(process.cwd(), 'data', 'demo-seed', slug, 'config.json')
    const raw = JSON.parse(await readFile(filePath, 'utf-8')) as unknown
    const parsed = SiteConfigSchema.safeParse(normalizeSiteConfig(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/**
 * Loads the built-in showcase demo artworks from `data/demo-seed/<slug>/works.json`.
 */
export async function getShowcaseDemoWorks(slug: string): Promise<Artwork[]> {
  if (!isShowcaseDemoSlug(slug)) return []
  try {
    const filePath = path.join(process.cwd(), 'data', 'demo-seed', slug, 'works.json')
    const raw = JSON.parse(await readFile(filePath, 'utf-8')) as unknown
    const list = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { works?: unknown }).works)
        ? (raw as { works: unknown[] }).works
        : []
    const parsed = z.array(ArtworkSchema).safeParse(list)
    return parsed.success ? parsed.data : []
  } catch {
    return []
  }
}
