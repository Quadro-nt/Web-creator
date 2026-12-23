import { z } from 'zod'
import { mediaUrlSchema } from './site-config.schema'

export const ArtworkSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1).max(160),
  year: z.number().int().min(1900).max(2100),
  medium: z.string().max(120),
  dimensions: z.string().max(80),
  price: z.number().positive().optional(),
  currency: z.enum(['PEN', 'USD']).default('PEN'),
  sold: z.boolean().default(false),
  images: z.array(mediaUrlSchema).min(1),
  description: z.string().max(4000).optional(),
  tags: z.array(z.string()).default([]),
  // Hybrid Qatalog + Web enrichment fields (Mix A + B)
  qatalogId: z.number().int().positive().optional(),
  source: z.enum(['qatalog', 'manual']).optional(),
  hiddenFromWeb: z.boolean().optional(),
  featured: z.boolean().optional(),
  series: z.string().max(120).optional(),
  edition: z.string().max(120).optional(),
  isEdition: z.boolean().optional(),
  curatorialNote: z.string().max(6000).optional(),
})

export type Artwork = z.infer<typeof ArtworkSchema>

export const WorksFileSchema = z.object({
  artistSlug: z.string(),
  works: z.array(ArtworkSchema),
})

export type WorksFile = z.infer<typeof WorksFileSchema>
