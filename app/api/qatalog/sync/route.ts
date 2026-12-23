import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSessionUserFromRequest } from '@/lib/auth/session'
import { verifyEditorRequest } from '@/lib/auth/verify-api-request'
import {
  enrichSiteConfigFromQatalog,
  fetchQatalogArtistBundle,
  mergeQatalogWorks,
  stabilizeQatalogImageUrls,
} from '@/lib/qatalog/sync'
import { defaultSiteConfig, SiteConfigSchema } from '@/lib/schemas/site-config.schema'
import { getStorageAdapter } from '@/lib/storage'
import { getWorksRepository } from '@/lib/works/repository'

const SyncPostSchema = z.object({
  artistSlug: z.string().min(1),
  handle: z.string().trim().max(40).optional(),
  apiKey: z.string().trim().max(200).optional(),
  currentConfig: z.unknown().optional(),
})

/**
 * GET /api/qatalog/sync?handle=...
 * Previews what Qatalog profile, artworks, and exhibitions are available for the signed-in artist
 * during onboarding before the site is even created.
 */
export async function GET(request: Request) {
  const user = await getSessionUserFromRequest(request)
  if (!user) {
    return NextResponse.json({ ok: false, error: 'No autenticado' }, { status: 401 })
  }

  const url = new URL(request.url)
  const handle = url.searchParams.get('handle')?.trim() || undefined
  const apiKey = request.headers.get('x-qatalog-api-key')?.trim() || undefined

  const bundle = await fetchQatalogArtistBundle({
    email: user.email,
    handle,
    apiKey,
  })

  return NextResponse.json({
    ok: true,
    found: bundle.found,
    mode: bundle.mode,
    profile: bundle.profile,
    artworksCount: bundle.artworks.length,
    projectsCount: bundle.projects.length,
    exhibitionsCount: bundle.exhibitions.length,
    sampleTitles: bundle.artworks.slice(0, 4).map((w) => w.title),
  })
}

/**
 * POST /api/qatalog/sync
 * Executes Hybrid Smart Merge (Mix A + B): pulls live Qatalog artworks, projects, profile, and
 * exhibitions, mirrors temporary signed images locally, preserves web-only enrichments, and saves.
 */
export async function POST(request: Request) {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = SyncPostSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Datos de sincronización inválidos' }, { status: 400 })
  }

  const auth = await verifyEditorRequest(request, parsed.data.artistSlug)
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status })
  }

  const sessionUser = await getSessionUserFromRequest(request)
  const artistSlug = auth.artistSlug

  const bundle = await fetchQatalogArtistBundle({
    email: sessionUser?.email,
    handle: parsed.data.handle,
    artistSlug,
    apiKey: parsed.data.apiKey,
  })

  if (!bundle.found) {
    return NextResponse.json(
      {
        ok: false,
        code: 'qatalog_not_found',
        error:
          'No encontramos obras públicas ni perfil vinculado en Qatalog todavía. Verifica tu handle de Qatalog (ej. tu-nombre en quadro-nt.com/estudio/tu-nombre) o pega tu llave personal de Qatalog.',
      },
      { status: 404 }
    )
  }

  const stabilizedIncoming = await Promise.all(
    bundle.artworks.map(async (aw) => ({
      ...aw,
      images: await stabilizeQatalogImageUrls({
        artistSlug,
        images: aw.images,
        qatalogId: aw.qatalogId,
      }),
    }))
  )

  const worksRepo = getWorksRepository()
  const existingWorks = await worksRepo.getWorks(artistSlug)
  const { works: mergedWorks, added, updated } = mergeQatalogWorks(existingWorks, stabilizedIncoming)
  await worksRepo.saveWorks(artistSlug, mergedWorks)

  const storage = getStorageAdapter()
  const baseConfigCandidate = parsed.data.currentConfig
    ? SiteConfigSchema.safeParse(parsed.data.currentConfig)
    : null
  const baseConfig = baseConfigCandidate?.success
    ? baseConfigCandidate.data
    : (await storage.getDraft(artistSlug)) ?? (await storage.getPublished(artistSlug)) ?? defaultSiteConfig

  const enrichedConfig = enrichSiteConfigFromQatalog(baseConfig, bundle, mergedWorks)
  await storage.saveDraft(artistSlug, enrichedConfig)

  revalidatePath(`/sites/${artistSlug}`, 'layout')

  return NextResponse.json({
    ok: true,
    mode: bundle.mode,
    added,
    updated,
    totalWorks: mergedWorks.length,
    exhibitionsCount: bundle.exhibitions.length,
    works: mergedWorks,
    config: enrichedConfig,
  })
}
