import { randomBytes } from 'crypto'
import { access, mkdir, readFile, rm, writeFile } from 'fs/promises'
import path from 'path'
import { validateNewArtistSlug, normalizeArtistSlug } from '../auth/reserved-slugs'
import { readLocalAuthUsers, writeLocalAuthUsers, type LocalArtistEntry } from '../auth/session'
import { hashTokenSha256 } from '../auth/token-validator'
import { getStorageBackend, getSupabaseAdminClient } from '../cloud/supabase-client'
import { SiteConfigSchema, type SiteConfig } from '../schemas/site-config.schema'

export type TemplateChoice = 'minimal-gallery' | 'editorial' | 'immersive'

export type ArtistSiteStatus = 'published' | 'draft-only' | 'pending-draft'

export type ArtistSummary = {
  slug: string
  displayName: string | null
  updatedAt: string
  template: TemplateChoice
  coverImageUrl: string | null
  accentColor: string
  backgroundColor: string
  status: ArtistSiteStatus
}

const SAFE_SLUG_RE = /^[a-z0-9-]+$/
const VALID_TEMPLATES = new Set<TemplateChoice>(['minimal-gallery', 'editorial', 'immersive'])

const TEMPLATE_PRESETS: Record<
  TemplateChoice,
  {
    styleTokens: SiteConfig['styleTokens']
    headerLayout: 'left' | 'centered' | 'minimal'
    buttonShape: 'square' | 'rounded' | 'pill'
  }
> = {
  'minimal-gallery': {
    styleTokens: {
      background: '#ffffff',
      text: '#1a1a1a',
      accent: '#b86b35',
      fontPair: 'dm-serif-inter',
      spacing: 'normal',
      artworkTreatment: 'margin',
    },
    headerLayout: 'minimal',
    buttonShape: 'rounded',
  },
  editorial: {
    styleTokens: {
      background: '#faf7f2',
      text: '#1c1917',
      accent: '#9a3412',
      fontPair: 'playfair-raleway',
      spacing: 'spacious',
      artworkTreatment: 'frame',
    },
    headerLayout: 'centered',
    buttonShape: 'square',
  },
  immersive: {
    styleTokens: {
      background: '#111111',
      text: '#f5f3ef',
      accent: '#d4a373',
      fontPair: 'cormorant-jost',
      spacing: 'spacious',
      artworkTreatment: 'bleed',
    },
    headerLayout: 'left',
    buttonShape: 'pill',
  },
}

function getArtistsBaseDir(baseDir?: string): string {
  return baseDir ?? path.join(process.cwd(), 'data', 'artists')
}

function isCloudMode(baseDir?: string): boolean {
  return !baseDir && getStorageBackend() === 'cloud'
}

async function readOptionalJson(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function computeSiteStatus(
  published: Record<string, unknown> | null,
  draft: Record<string, unknown> | null
): ArtistSiteStatus {
  if (published && draft) {
    return JSON.stringify(published) === JSON.stringify(draft) ? 'published' : 'pending-draft'
  }
  if (published) return 'published'
  return 'draft-only'
}

function buildArtistSummary(params: {
  slug: string
  displayName: string | null
  updatedAt: string
  published: Record<string, unknown> | null
  draft: Record<string, unknown> | null
}): ArtistSummary {
  const activeConfig = params.draft ?? params.published
  const rawTemplate = activeConfig?.template
  const template: TemplateChoice =
    typeof rawTemplate === 'string' && VALID_TEMPLATES.has(rawTemplate as TemplateChoice)
      ? (rawTemplate as TemplateChoice)
      : 'minimal-gallery'

  const identity =
    activeConfig?.identity && typeof activeConfig.identity === 'object'
      ? (activeConfig.identity as Record<string, unknown>)
      : null
  const coverImageUrl =
    typeof identity?.coverImageUrl === 'string' && identity.coverImageUrl.trim().length > 0
      ? identity.coverImageUrl
      : null

  const styleTokens =
    activeConfig?.styleTokens && typeof activeConfig.styleTokens === 'object'
      ? (activeConfig.styleTokens as Record<string, unknown>)
      : null
  const accentColor =
    typeof styleTokens?.accent === 'string' && styleTokens.accent.trim().length > 0
      ? styleTokens.accent
      : '#9A5220'
  const backgroundColor =
    typeof styleTokens?.background === 'string' && styleTokens.background.trim().length > 0
      ? styleTokens.background
      : '#FAF8F5'

  return {
    slug: params.slug,
    displayName: params.displayName,
    updatedAt: params.updatedAt,
    template,
    coverImageUrl,
    accentColor,
    backgroundColor,
    status: computeSiteStatus(params.published, params.draft),
  }
}

/** Builds and validates an initial SiteConfig tailored to the chosen template. */
export function buildInitialSiteConfig(params: {
  displayName: string
  template: TemplateChoice
  whatsappNumber?: string
}): SiteConfig {
  const cleanName = params.displayName.trim().slice(0, 80)
  const preset = TEMPLATE_PRESETS[params.template]
  const cleanWhatsapp = params.whatsappNumber?.trim() || undefined

  return SiteConfigSchema.parse({
    template: params.template,
    styleTokens: preset.styleTokens,
    button: {
      shape: preset.buttonShape,
      style: 'filled',
      buyText: 'Consultar precio',
    },
    sizes: {
      typeScale: 'medium',
      artworkSize: 'medium',
      columns: '3',
      contentWidth: 'mid',
    },
    animations: {
      scrollReveal: 'soft',
      hoverEffect: 'info',
      pageTransition: 'fade',
    },
    navigation: {
      type: 'top',
      sticky: true,
    },
    header: {
      layout: preset.headerLayout,
      ...(cleanWhatsapp ? { showWhatsappIcon: true, whatsappNumber: cleanWhatsapp } : {}),
    },
    footer: {
      enabled: true,
      ...(cleanWhatsapp ? { whatsapp: cleanWhatsapp } : {}),
    },
    pages: [
      {
        slug: 'home',
        title: cleanName,
        isHome: true,
        showInNav: true,
        sections: [
          { id: 'cover', type: 'cover', variant: 'fullscreen', visible: true, content: {} },
          { id: 'artworks', type: 'artworks', variant: 'grid', visible: true, content: {} },
          { id: 'bio', type: 'bio', variant: 'split', visible: true, content: {} },
          { id: 'exhibitions', type: 'exhibitions', variant: 'list', visible: false, content: {} },
          { id: 'contact', type: 'contact', variant: 'simple', visible: true, content: {} },
        ],
      },
    ],
    identity: {
      siteTitle: cleanName,
    },
  })
}

/** Lists all artist sites owned by the given user ID, ordered from most recently updated to oldest. */
export async function getArtistsByUserId(
  userId: string,
  baseDir?: string
): Promise<ArtistSummary[]> {
  if (!userId) return []

  if (isCloudMode(baseDir)) {
    const supabase = getSupabaseAdminClient()
    const { data, error } = await supabase
      .from('artists')
      .select('slug, display_name, updated_at, config_published, config_draft')
      .eq('owner_user_id', userId)
      .order('updated_at', { ascending: false })

    if (error || !Array.isArray(data)) return []

    return data.map((row) => {
      const rec = row as {
        slug: string
        display_name?: string | null
        updated_at?: string | null
        config_published?: Record<string, unknown> | null
        config_draft?: Record<string, unknown> | null
      }
      return buildArtistSummary({
        slug: rec.slug,
        displayName: rec.display_name ?? null,
        updatedAt: rec.updated_at ?? new Date(0).toISOString(),
        published: rec.config_published ?? null,
        draft: rec.config_draft ?? null,
      })
    })
  }

  const users = await readLocalAuthUsers(baseDir)
  const user = users.find((u) => u.id === userId)
  if (!user) return []

  const entries: LocalArtistEntry[] = Array.isArray(user.artistSlugs)
    ? user.artistSlugs
    : user.artistSlug
      ? [
          {
            slug: user.artistSlug,
            displayName: user.displayName ?? null,
            updatedAt: new Date(0).toISOString(),
          },
        ]
      : []

  const baseArtistsDir = getArtistsBaseDir(baseDir)
  const summaries = await Promise.all(
    entries.map(async (entry) => {
      const artistDir = path.join(baseArtistsDir, entry.slug)
      const [published, draft] = await Promise.all([
        readOptionalJson(path.join(artistDir, 'config.published.json')),
        readOptionalJson(path.join(artistDir, 'config.draft.json')),
      ])
      return buildArtistSummary({
        slug: entry.slug,
        displayName: entry.displayName ?? null,
        updatedAt: entry.updatedAt,
        published,
        draft,
      })
    })
  )

  return summaries.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

/** Finds a specific artist site only if it belongs to the given user ID. */
export async function getArtistBySlugAndUserId(
  slug: string,
  userId: string,
  baseDir?: string
): Promise<ArtistSummary | null> {
  if (!userId || !slug || !SAFE_SLUG_RE.test(slug)) return null

  if (isCloudMode(baseDir)) {
    const supabase = getSupabaseAdminClient()
    const { data, error } = await supabase
      .from('artists')
      .select('slug, display_name, updated_at, config_published, config_draft')
      .eq('slug', slug)
      .eq('owner_user_id', userId)
      .maybeSingle()

    if (error || !data) return null
    const rec = data as {
      slug: string
      display_name?: string | null
      updated_at?: string | null
      config_published?: Record<string, unknown> | null
      config_draft?: Record<string, unknown> | null
    }
    return buildArtistSummary({
      slug: rec.slug,
      displayName: rec.display_name ?? null,
      updatedAt: rec.updated_at ?? new Date(0).toISOString(),
      published: rec.config_published ?? null,
      draft: rec.config_draft ?? null,
    })
  }

  const all = await getArtistsByUserId(userId, baseDir)
  return all.find((artist) => artist.slug === slug) ?? null
}

/**
 * @deprecated Use `getArtistsByUserId` or `getArtistBySlugAndUserId` instead.
 * Finds the most recent artist site owned by the given user ID, or null if none exists.
 */
export async function getArtistByUserId(
  userId: string,
  baseDir?: string
): Promise<{ slug: string; displayName: string | null } | null> {
  const artists = await getArtistsByUserId(userId, baseDir)
  const first = artists[0]
  if (!first) return null
  return {
    slug: first.slug,
    displayName: first.displayName,
  }
}

/** Validates a candidate slug and checks whether it is available to claim. */
export async function isSlugAvailable(
  rawSlug: string,
  baseDir?: string
): Promise<{ available: boolean; normalizedSlug: string; reason?: string }> {
  const validation = validateNewArtistSlug(rawSlug)
  if (!validation.ok) {
    return {
      available: false,
      normalizedSlug: normalizeArtistSlug(rawSlug),
      reason: validation.error,
    }
  }

  const { slug } = validation

  if (isCloudMode(baseDir)) {
    const supabase = getSupabaseAdminClient()
    const { data, error } = await supabase
      .from('artists')
      .select('slug')
      .eq('slug', slug)
      .maybeSingle()

    if (error) {
      return {
        available: false,
        normalizedSlug: slug,
        reason: 'No se pudo verificar la disponibilidad del subdominio.',
      }
    }

    if (data) {
      return {
        available: false,
        normalizedSlug: slug,
        reason: 'Este subdominio ya está en uso.',
      }
    }

    return { available: true, normalizedSlug: slug }
  }

  const publishedPath = path.join(getArtistsBaseDir(baseDir), slug, 'config.published.json')
  try {
    await access(publishedPath)
    return {
      available: false,
      normalizedSlug: slug,
      reason: 'Este subdominio ya está en uso.',
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { available: true, normalizedSlug: slug }
    }
    throw err
  }
}

/** Creates an initial published site and works store owned by the authenticated user. */
export async function createArtistSiteForUser(
  params: {
    userId: string
    email: string
    displayName: string
    slug: string
    template: TemplateChoice
    whatsappNumber?: string
  },
  baseDir?: string
): Promise<{ ok: true; slug: string; config: SiteConfig } | { ok: false; status: 400 | 409; error: string }> {
  const cleanDisplayName = params.displayName.trim()
  if (!cleanDisplayName) {
    return { ok: false, status: 400, error: 'El nombre artístico es obligatorio.' }
  }

  const slugValidation = validateNewArtistSlug(params.slug)
  if (!slugValidation.ok) {
    return { ok: false, status: 400, error: slugValidation.error }
  }

  const availability = await isSlugAvailable(slugValidation.slug, baseDir)
  if (!availability.available) {
    return {
      ok: false,
      status: 409,
      error: availability.reason ?? 'Este subdominio no está disponible.',
    }
  }

  const slug = slugValidation.slug
  const config = buildInitialSiteConfig({
    displayName: cleanDisplayName,
    template: params.template,
    whatsappNumber: params.whatsappNumber,
  })
  const now = new Date().toISOString()

  if (isCloudMode(baseDir)) {
    const supabase = getSupabaseAdminClient()
    const tokenHash = hashTokenSha256(randomBytes(24).toString('hex'))

    const { error: insertError } = await supabase.from('artists').insert({
      slug,
      token_hash: tokenHash,
      owner_user_id: params.userId,
      owner_email: params.email,
      display_name: cleanDisplayName,
      config_published: config,
      config_draft: null,
      updated_at: now,
    })

    if (insertError) {
      const status = insertError.code === '23505' ? 409 : 400
      return {
        ok: false,
        status,
        error: status === 409 ? 'Este subdominio ya está en uso.' : insertError.message,
      }
    }

    const { error: worksError } = await supabase
      .from('works')
      .upsert({ artist_slug: slug, items: [], updated_at: now }, { onConflict: 'artist_slug' })

    if (worksError) {
      return { ok: false, status: 400, error: worksError.message }
    }

    return { ok: true, slug, config }
  }

  const artistDir = path.join(getArtistsBaseDir(baseDir), slug)
  await mkdir(artistDir, { recursive: true })
  await writeFile(
    path.join(artistDir, 'config.published.json'),
    `${JSON.stringify(config, null, 2)}\n`,
    'utf-8'
  )
  await writeFile(path.join(artistDir, 'works.json'), '[]\n', 'utf-8')

  const users = await readLocalAuthUsers(baseDir)
  const existingUser = users.find((u) => u.id === params.userId)
  const newEntry: LocalArtistEntry = {
    slug,
    displayName: cleanDisplayName,
    updatedAt: now,
  }

  if (existingUser) {
    const currentEntries: LocalArtistEntry[] = Array.isArray(existingUser.artistSlugs)
      ? existingUser.artistSlugs.filter((item) => item.slug !== slug)
      : existingUser.artistSlug && existingUser.artistSlug !== slug
        ? [
            {
              slug: existingUser.artistSlug,
              displayName: existingUser.displayName ?? null,
              updatedAt: new Date(0).toISOString(),
            },
          ]
        : []
    existingUser.artistSlugs = [newEntry, ...currentEntries]
    existingUser.artistSlug = slug
    existingUser.displayName = cleanDisplayName
  } else {
    users.push({
      id: params.userId,
      email: params.email,
      passwordHash: '',
      artistSlug: slug,
      displayName: cleanDisplayName,
      artistSlugs: [newEntry],
    })
  }
  await writeLocalAuthUsers(users, baseDir)

  return { ok: true, slug, config }
}

/** Permanently deletes an artist site owned by the user after verifying slug confirmation. */
export async function deleteArtistSiteForUser(
  params: {
    slug: string
    userId: string
    confirmSlug: string
  },
  baseDir?: string
): Promise<{ ok: true } | { ok: false; status: 400 | 404; error: string }> {
  if (!params.userId || !params.slug || !SAFE_SLUG_RE.test(params.slug)) {
    return { ok: false, status: 404, error: 'Sitio no encontrado.' }
  }

  if (params.confirmSlug.trim() !== params.slug) {
    return { ok: false, status: 400, error: 'El slug de confirmación no coincide.' }
  }

  const owned = await getArtistBySlugAndUserId(params.slug, params.userId, baseDir)
  if (!owned) {
    return { ok: false, status: 404, error: 'Sitio no encontrado.' }
  }

  if (isCloudMode(baseDir)) {
    const supabase = getSupabaseAdminClient()
    const { error } = await supabase
      .from('artists')
      .delete()
      .eq('slug', params.slug)
      .eq('owner_user_id', params.userId)

    if (error) {
      return { ok: false, status: 400, error: error.message }
    }
    return { ok: true }
  }

  const users = await readLocalAuthUsers(baseDir)
  const existingUser = users.find((u) => u.id === params.userId)
  if (existingUser) {
    const prevEntries: LocalArtistEntry[] = Array.isArray(existingUser.artistSlugs)
      ? existingUser.artistSlugs
      : existingUser.artistSlug
        ? [
            {
              slug: existingUser.artistSlug,
              displayName: existingUser.displayName ?? null,
              updatedAt: new Date(0).toISOString(),
            },
          ]
        : []
    const remaining = prevEntries.filter((item) => item.slug !== params.slug)
    existingUser.artistSlugs = remaining
    existingUser.artistSlug = remaining[0]?.slug
    existingUser.displayName = remaining[0]?.displayName ?? undefined
    await writeLocalAuthUsers(users, baseDir)
  }

  await rm(path.join(getArtistsBaseDir(baseDir), params.slug), { recursive: true, force: true })
  return { ok: true }
}
