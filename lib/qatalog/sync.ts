import { createHmac } from 'crypto'
import {
  createLocalMediaAdapter,
  hasValidImageMagicBytes,
  MAX_MEDIA_SIZE_BYTES,
  type MediaAdapter,
} from '@/lib/media/media-adapter'
import { isAllowedMediaUrl, type SiteConfig } from '@/lib/schemas/site-config.schema'
import { ArtworkSchema, type Artwork } from '@/lib/schemas/works.schema'

export type QatalogSyncMode = 's2s' | 'api_key' | 'public_handle'

export type QatalogProfileBundle = {
  handle: string
  displayName: string
  bio: string
  discipline: string
  location: string
  instagram: string
  whatsapp: string
  avatarUrl: string
  priceVisibility: 'show' | 'hide' | 'on_request'
}

export type QatalogProjectBundle = {
  id: number
  name: string
  slug: string
  description: string
  artworkIds: number[]
}

export type QatalogExhibitionBundle = {
  title: string
  place: string
  year: number
  kind?: string
}

export type QatalogIncomingArtwork = {
  qatalogId: number
  title: string
  year: number
  medium: string
  dimensions: string
  price?: number
  currency: 'PEN' | 'USD'
  sold: boolean
  description?: string
  tags: string[]
  series?: string
  edition?: string
  images: Array<{ url: string; permanent: boolean }>
}

export type QatalogArtistBundle = {
  found: boolean
  mode: QatalogSyncMode
  profile: QatalogProfileBundle | null
  artworks: QatalogIncomingArtwork[]
  projects: QatalogProjectBundle[]
  exhibitions: QatalogExhibitionBundle[]
}

export function getQatalogHubOrigin(): string {
  const configured = process.env.QUADRO_HUB_URL?.trim().replace(/\/+$/, '')
  return configured || 'https://quadro-nt.com'
}

export function signQatalogSitesSyncRequest(secret: string, email: string, tsSeconds: number): string {
  const cleanEmail = email.trim().toLowerCase()
  const digest = createHmac('sha256', secret.trim())
    .update(`sites-sync-v1:${cleanEmail}:${tsSeconds}`)
    .digest('hex')
  return `sha256=${digest}`
}

export function slugifyWorkTitle(raw: string, fallback = 'obra'): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return clean || fallback
}

function absolutizeHubUrl(hubOrigin: string, rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return ''
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `${hubOrigin.replace(/\/+$/, '')}/${trimmed.replace(/^\/+/, '')}`
}

function isTemporarySignedMediaUrl(url: string): boolean {
  return /[?&](?:exp|sig)=/i.test(url) && !/\/public_image\.php/i.test(url)
}

function normalizePriceVisibility(raw: unknown): 'show' | 'hide' | 'on_request' {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (val === 'show' || val === 'hide' || val === 'on_request') return val
  return 'on_request'
}

function normalizeHandleCandidate(raw: string | undefined | null): string {
  if (!raw) return ''
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  timeoutMs = 10_000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      cache: 'no-store',
    })
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
    return { ok: res.ok, status: res.status, data }
  } catch {
    return { ok: false, status: 0, data: null }
  } finally {
    clearTimeout(timer)
  }
}

function parseS2sBundle(hubOrigin: string, data: Record<string, unknown>): QatalogArtistBundle {
  if (!data.found) {
    return {
      found: false,
      mode: 's2s',
      profile: null,
      artworks: [],
      projects: [],
      exhibitions: [],
    }
  }

  const rawProfile = (data.profile && typeof data.profile === 'object'
    ? data.profile
    : null) as Record<string, unknown> | null

  const profile: QatalogProfileBundle | null = rawProfile
    ? {
        handle: String(rawProfile.handle ?? '').trim(),
        displayName: String(rawProfile.display_name ?? '').trim(),
        bio: String(rawProfile.bio ?? '').trim(),
        discipline: String(rawProfile.discipline ?? '').trim(),
        location: String(rawProfile.location ?? '').trim(),
        instagram: String(rawProfile.contact_instagram ?? '').trim(),
        whatsapp: String(rawProfile.contact_whatsapp ?? '').trim(),
        avatarUrl: absolutizeHubUrl(hubOrigin, rawProfile.avatar_url),
        priceVisibility: normalizePriceVisibility(rawProfile.price_visibility),
      }
    : null

  const projects: QatalogProjectBundle[] = Array.isArray(data.projects)
    ? data.projects
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => ({
          id: Number(p.id) || 0,
          name: String(p.name ?? '').trim(),
          slug: String(p.slug ?? '').trim(),
          description: String(p.description ?? '').trim(),
          artworkIds: Array.isArray(p.artwork_ids)
            ? p.artwork_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
            : [],
        }))
        .filter((p) => p.name.length > 0)
    : []

  const artworks: QatalogIncomingArtwork[] = Array.isArray(data.artworks)
    ? data.artworks
        .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
        .map((w) => {
          const imagesRaw = Array.isArray(w.images) ? w.images : []
          const images = imagesRaw
            .map((entry) => {
              if (typeof entry === 'string') {
                const full = absolutizeHubUrl(hubOrigin, entry)
                return full ? { url: full, permanent: !isTemporarySignedMediaUrl(full) } : null
              }
              if (entry && typeof entry === 'object') {
                const rec = entry as Record<string, unknown>
                const full = absolutizeHubUrl(hubOrigin, rec.url)
                return full
                  ? {
                      url: full,
                      permanent:
                        typeof rec.permanent === 'boolean'
                          ? rec.permanent
                          : !isTemporarySignedMediaUrl(full),
                    }
                  : null
              }
              return null
            })
            .filter((img): img is { url: string; permanent: boolean } => Boolean(img))

          const priceNum = typeof w.price === 'number' && w.price > 0 ? w.price : undefined
          const priceVis = normalizePriceVisibility(
            w.price_visibility ?? profile?.priceVisibility ?? 'on_request'
          )
          const currency: 'PEN' | 'USD' =
            String(w.currency ?? 'USD').toUpperCase() === 'PEN' ? 'PEN' : 'USD'
          const yearRaw = Number(w.year)
          const year =
            Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2100
              ? Math.trunc(yearRaw)
              : new Date().getFullYear()

          return {
            qatalogId: Number(w.id) || 0,
            title: String(w.title ?? '').trim(),
            year,
            medium: String(w.medium ?? '').trim(),
            dimensions: String(w.dimensions ?? '').trim(),
            ...(priceNum !== undefined && priceVis !== 'hide' ? { price: priceNum } : {}),
            currency,
            sold: Boolean(w.sold) || String(w.status ?? '').toLowerCase() === 'vendido',
            ...(String(w.description ?? '').trim()
              ? { description: String(w.description).trim() }
              : {}),
            tags: Array.isArray(w.tags)
              ? w.tags.map((t) => String(t).trim()).filter(Boolean)
              : [],
            ...(String(w.series ?? '').trim() ? { series: String(w.series).trim() } : {}),
            ...(String(w.edition_info ?? '').trim()
              ? { edition: String(w.edition_info).trim() }
              : {}),
            images,
          }
        })
        .filter((w) => w.qatalogId > 0 && w.title.length > 0 && w.images.length > 0)
    : []

  const exhibitions: QatalogExhibitionBundle[] = Array.isArray(data.exhibitions)
    ? data.exhibitions
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          title: String(e.title ?? '').trim(),
          place: String(e.place ?? '').trim(),
          year: Number(e.year) || new Date().getFullYear(),
          ...(String(e.kind ?? '').trim() ? { kind: String(e.kind).trim() } : {}),
        }))
        .filter((e) => e.title.length > 0)
    : []

  return {
    found: Boolean(profile || artworks.length > 0),
    mode: 's2s',
    profile,
    artworks,
    projects,
    exhibitions,
  }
}

async function fetchViaPersonalApiKey(
  hubOrigin: string,
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<QatalogArtistBundle | null> {
  const headers = { Authorization: `Bearer ${apiKey.trim()}` }
  const [summaryRes, worksRes, projectsRes] = await Promise.all([
    fetchJsonWithTimeout(`${hubOrigin}/api/free/assistant.php?resource=summary`, { headers }, fetchImpl),
    fetchJsonWithTimeout(`${hubOrigin}/api/free/assistant.php?resource=artworks`, { headers }, fetchImpl),
    fetchJsonWithTimeout(`${hubOrigin}/api/free/assistant.php?resource=projects`, { headers }, fetchImpl),
  ])

  if (!worksRes.ok || !worksRes.data?.ok) return null

  const rawProfile = (summaryRes.data?.profile && typeof summaryRes.data.profile === 'object'
    ? summaryRes.data.profile
    : null) as Record<string, unknown> | null

  const profile: QatalogProfileBundle | null = rawProfile
    ? {
        handle: String(rawProfile.handle ?? '').trim(),
        displayName: String(rawProfile.display_name ?? '').trim(),
        bio: String(rawProfile.bio ?? '').trim(),
        discipline: String(rawProfile.discipline ?? '').trim(),
        location: String(rawProfile.location ?? '').trim(),
        instagram: String(rawProfile.contact_instagram ?? '').trim(),
        whatsapp: String(rawProfile.contact_whatsapp ?? '').trim(),
        avatarUrl: absolutizeHubUrl(hubOrigin, rawProfile.avatar_url),
        priceVisibility: normalizePriceVisibility(rawProfile.price_visibility),
      }
    : null

  const projects: QatalogProjectBundle[] = Array.isArray(projectsRes.data?.projects)
    ? (projectsRes.data.projects as unknown[])
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => ({
          id: Number(p.id) || 0,
          name: String(p.name ?? '').trim(),
          slug: String(p.slug ?? '').trim(),
          description: String(p.description ?? '').trim(),
          artworkIds: Array.isArray(p.artwork_ids)
            ? p.artwork_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
            : [],
        }))
        .filter((p) => p.name.length > 0)
    : []

  const projectByArtwork = new Map<number, string[]>()
  for (const proj of projects) {
    for (const aid of proj.artworkIds) {
      const prev = projectByArtwork.get(aid) ?? []
      prev.push(proj.name)
      projectByArtwork.set(aid, prev)
    }
  }

  const exhibitions: QatalogExhibitionBundle[] = []
  const seenExh = new Set<string>()
  const artworksRaw = Array.isArray(worksRes.data.artworks)
    ? (worksRes.data.artworks as unknown[])
    : []

  const artworks: QatalogIncomingArtwork[] = []
  for (const item of artworksRaw) {
    if (!item || typeof item !== 'object') continue
    const w = item as Record<string, unknown>
    const qatalogId = Number(w.id) || 0
    const title = String(w.title ?? '').trim()
    if (!qatalogId || !title) continue

    const mediaArr = Array.isArray(w.media) ? w.media : []
    const images = mediaArr
      .map((m) => {
        if (!m || typeof m !== 'object') return null
        const url = absolutizeHubUrl(hubOrigin, (m as Record<string, unknown>).url)
        return url ? { url, permanent: !isTemporarySignedMediaUrl(url) } : null
      })
      .filter((img): img is { url: string; permanent: boolean } => Boolean(img))
    if (images.length === 0 && typeof w.image_url === 'string' && w.image_url.trim()) {
      const fallbackUrl = absolutizeHubUrl(hubOrigin, w.image_url)
      if (fallbackUrl) {
        images.push({ url: fallbackUrl, permanent: !isTemporarySignedMediaUrl(fallbackUrl) })
      }
    }
    if (images.length === 0) continue

    const yearRaw = Number(w.year)
    const year =
      Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2100
        ? Math.trunc(yearRaw)
        : new Date().getFullYear()
    const priceCents = typeof w.price_cents === 'number' ? w.price_cents : 0
    const priceUsd =
      typeof w.price_usd === 'number' && w.price_usd > 0
        ? w.price_usd
        : priceCents > 0
          ? Math.round(priceCents) / 100
          : undefined
    const currency = String(w.currency_code ?? 'USD').toUpperCase() === 'PEN' ? 'PEN' : 'USD'
    const seriesNames = projectByArtwork.get(qatalogId) ?? []
    const medCat = String(w.medium_category ?? '').trim()
    const tags = Array.from(new Set([...seriesNames, ...(medCat ? [medCat] : [])]))

    if (Boolean(w.on_display) && typeof w.current_venue === 'string' && w.current_venue.trim()) {
      const venue = w.current_venue.trim()
      const key = `actual|${title}|${venue}`.toLowerCase()
      if (!seenExh.has(key)) {
        seenExh.add(key)
        exhibitions.push({
          title: `En exhibición — ${title}`,
          place: venue,
          year: new Date().getFullYear(),
          kind: 'Actual',
        })
      }
    }
    if (Array.isArray(w.exhibition_history)) {
      for (const exh of w.exhibition_history) {
        if (!exh || typeof exh !== 'object') continue
        const rec = exh as Record<string, unknown>
        const eTitle = String(rec.title ?? '').trim()
        const eVenue = String(rec.venue ?? '').trim()
        const eCity = String(rec.city ?? '').trim()
        const eDate = String(rec.date ?? '').trim()
        if (!eTitle && !eVenue) continue
        const yearMatch = eDate.match(/\b(19\d{2}|20\d{2})\b/)
        const eYear = yearMatch ? Number(yearMatch[1]) : year
        const place = [eVenue, eCity].filter(Boolean).join(', ') || 'Espacio cultural'
        const finalTitle = eTitle || eVenue
        const key = `${finalTitle}|${place}|${eYear}`.toLowerCase()
        if (!seenExh.has(key)) {
          seenExh.add(key)
          exhibitions.push({ title: finalTitle, place, year: eYear, kind: 'Exposición' })
        }
      }
    }

    artworks.push({
      qatalogId,
      title,
      year,
      medium: String(w.medium ?? '').trim(),
      dimensions: String(w.size_label ?? '').trim(),
      ...(priceUsd !== undefined ? { price: priceUsd } : {}),
      currency,
      sold: String(w.status ?? '').toLowerCase() === 'vendido',
      ...(String(w.notes ?? '').trim() ? { description: String(w.notes).trim() } : {}),
      tags,
      ...(seriesNames[0] ? { series: seriesNames[0] } : {}),
      ...(String(w.edition_info ?? '').trim() ? { edition: String(w.edition_info).trim() } : {}),
      images,
    })
  }

  return {
    found: Boolean(profile || artworks.length > 0),
    mode: 'api_key',
    profile,
    artworks,
    projects,
    exhibitions: exhibitions.sort((a, b) => b.year - a.year),
  }
}

async function fetchViaPublicHandle(
  hubOrigin: string,
  handle: string,
  fetchImpl: typeof fetch
): Promise<QatalogArtistBundle | null> {
  const cleanHandle = normalizeHandleCandidate(handle)
  if (cleanHandle.length < 3) return null

  const res = await fetchJsonWithTimeout(
    `${hubOrigin}/api/free/portfolio/public.php?handle=${encodeURIComponent(cleanHandle)}`,
    { method: 'GET' },
    fetchImpl
  )
  if (!res.ok || !res.data?.ok) return null

  const rawProfile = (res.data.profile && typeof res.data.profile === 'object'
    ? res.data.profile
    : null) as Record<string, unknown> | null

  const profile: QatalogProfileBundle | null = rawProfile
    ? {
        handle: String(rawProfile.handle ?? cleanHandle).trim(),
        displayName: String(rawProfile.display_name ?? '').trim(),
        bio: String(rawProfile.bio ?? '').trim(),
        discipline: '',
        location: String(rawProfile.location ?? '').trim(),
        instagram: String(rawProfile.contact_instagram ?? '').trim(),
        whatsapp: String(rawProfile.contact_whatsapp ?? '').trim(),
        avatarUrl: absolutizeHubUrl(hubOrigin, rawProfile.avatar_url),
        priceVisibility: 'on_request',
      }
    : null

  const rawWorks = Array.isArray(res.data.artworks) ? (res.data.artworks as unknown[]) : []
  const artworks: QatalogIncomingArtwork[] = rawWorks
    .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
    .map((w) => {
      const media = Array.isArray(w.media) ? w.media : []
      const images = media
        .map((m) => {
          if (!m || typeof m !== 'object') return null
          const url = absolutizeHubUrl(hubOrigin, (m as Record<string, unknown>).url)
          return url ? { url, permanent: true } : null
        })
        .filter((img): img is { url: string; permanent: boolean } => Boolean(img))

      const priceObj =
        w.price && typeof w.price === 'object' ? (w.price as Record<string, unknown>) : null
      const priceAmount =
        priceObj?.mode === 'show' && typeof priceObj.amount === 'number' && priceObj.amount > 0
          ? priceObj.amount
          : undefined
      const currency: 'PEN' | 'USD' =
        String(priceObj?.currency ?? 'USD').toUpperCase() === 'PEN' ? 'PEN' : 'USD'
      const yearRaw = Number(w.year)
      const year =
        Number.isFinite(yearRaw) && yearRaw >= 1900 && yearRaw <= 2100
          ? Math.trunc(yearRaw)
          : new Date().getFullYear()
      const medCat = String(w.medium_category ?? '').trim()

      return {
        qatalogId: Number(w.id) || 0,
        title: String(w.title ?? '').trim(),
        year,
        medium: String(w.medium ?? '').trim(),
        dimensions: String(w.size_label ?? '').trim(),
        ...(priceAmount !== undefined ? { price: priceAmount } : {}),
        currency,
        sold: String(w.status ?? '').toLowerCase() === 'vendido',
        tags: medCat ? [medCat] : [],
        images,
      }
    })
    .filter((w) => w.qatalogId > 0 && w.title.length > 0 && w.images.length > 0)

  return {
    found: Boolean(profile || artworks.length > 0),
    mode: 'public_handle',
    profile,
    artworks,
    projects: [],
    exhibitions: [],
  }
}

/**
 * Fetches an artist's Qatalog profile, artworks, projects, and exhibitions using the
 * best available channel:
 *  1. Personal Qatalog API Key (`qtk_...`) if provided explicitly
 *  2. Signed S2S `sites_sync.php` using `QUADRO_COMMERCIAL_SSO_SECRET` + user email
 *  3. Public Qatalog handle lookup (`portfolio/public.php?handle=...`)
 */
export async function fetchQatalogArtistBundle(params: {
  email?: string
  handle?: string
  artistSlug?: string
  apiKey?: string
  hubOrigin?: string
  ssoSecret?: string
  fetchImpl?: typeof fetch
}): Promise<QatalogArtistBundle> {
  const fetchImpl = params.fetchImpl ?? fetch
  const hubOrigin = (params.hubOrigin ?? getQatalogHubOrigin()).replace(/\/+$/, '')
  const secret = (params.ssoSecret ?? process.env.QUADRO_COMMERCIAL_SSO_SECRET ?? '').trim()

  if (params.apiKey?.trim()) {
    const viaKey = await fetchViaPersonalApiKey(hubOrigin, params.apiKey.trim(), fetchImpl)
    if (viaKey && viaKey.found) return viaKey
  }

  if (secret && params.email?.trim()) {
    const ts = Math.floor(Date.now() / 1000)
    const cleanEmail = params.email.trim().toLowerCase()
    const sig = signQatalogSitesSyncRequest(secret, cleanEmail, ts)
    const url = `${hubOrigin}/api/free/sites_sync.php?email=${encodeURIComponent(cleanEmail)}&ts=${ts}`
    const s2s = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: { 'X-Quadro-Sites-Signature': sig },
      },
      fetchImpl
    )
    if (s2s.ok && s2s.data?.ok) {
      const parsed = parseS2sBundle(hubOrigin, s2s.data)
      if (parsed.found || !params.handle) {
        if (parsed.found) return parsed
      }
    }
  }

  const candidateHandles = Array.from(
    new Set(
      [
        params.handle,
        params.artistSlug,
        params.email ? params.email.split('@')[0] : '',
      ]
        .map((c) => normalizeHandleCandidate(c))
        .filter((c) => c.length >= 3)
    )
  )

  for (const candidate of candidateHandles) {
    const viaPublic = await fetchViaPublicHandle(hubOrigin, candidate, fetchImpl)
    if (viaPublic && viaPublic.found) return viaPublic
  }

  return {
    found: false,
    mode: secret ? 's2s' : 'public_handle',
    profile: null,
    artworks: [],
    projects: [],
    exhibitions: [],
  }
}

/**
 * Mirrors temporary signed Qatalog media URLs into persistent local artist uploads
 * (`/uploads/<artistSlug>/...`) so artwork images never expire after 7 days.
 */
export async function stabilizeQatalogImageUrls(params: {
  artistSlug: string
  images: Array<{ url: string; permanent: boolean }>
  qatalogId: number
  mediaAdapter?: MediaAdapter
  fetchImpl?: typeof fetch
}): Promise<string[]> {
  const adapter = params.mediaAdapter ?? createLocalMediaAdapter()
  const fetchImpl = params.fetchImpl ?? fetch
  const resolved: string[] = []

  for (let i = 0; i < params.images.length; i += 1) {
    const item = params.images[i]
    if (item.permanent && isAllowedMediaUrl(item.url)) {
      resolved.push(item.url)
      continue
    }

    try {
      const res = await fetchImpl(item.url, { cache: 'no-store' })
      if (res.ok) {
        const contentType = (res.headers.get('content-type') ?? 'image/webp')
          .split(';')[0]
          .trim()
          .toLowerCase()
        const arrBuf = await res.arrayBuffer()
        const buf = Buffer.from(arrBuf)
        if (
          buf.byteLength > 0 &&
          buf.byteLength <= MAX_MEDIA_SIZE_BYTES &&
          hasValidImageMagicBytes(contentType, buf)
        ) {
          const saved = await adapter.save(
            params.artistSlug,
            `qatalog-${params.qatalogId}-${i + 1}.webp`,
            contentType,
            buf
          )
          resolved.push(saved.url)
          continue
        }
      }
    } catch {
      // Fall through to HTTPS URL if allowed
    }

    if (isAllowedMediaUrl(item.url)) {
      resolved.push(item.url)
    }
  }

  return resolved
}

/**
 * Hybrid Smart Merge (Mix A + B):
 * - Updates live Qatalog truth (price, currency, sold status, dimensions, medium, year, series, tags, images).
 * - Preserves web-only artist enrichments (`curatorialNote`, `hiddenFromWeb`, `featured`,
 *   longer custom web `description`, custom display order, and `source: 'manual'` works).
 */
export function mergeQatalogWorks(
  existingWorks: Artwork[],
  incomingWorks: Array<Omit<QatalogIncomingArtwork, 'images'> & { images: string[] }>
): { works: Artwork[]; added: number; updated: number } {
  const byQatalogId = new Map<number, Artwork>()
  const byTitleKey = new Map<string, Artwork>()

  for (const existing of existingWorks) {
    if (existing.qatalogId) {
      byQatalogId.set(existing.qatalogId, existing)
    }
    byTitleKey.set(slugifyWorkTitle(existing.title, existing.slug), existing)
  }

  const usedSlugs = new Set<string>(existingWorks.map((w) => w.slug))
  const matchedExistingSlugs = new Set<string>()
  const incomingBySlug = new Map<string, Artwork>()
  const newWorks: Artwork[] = []
  let added = 0
  let updated = 0

  for (const inc of incomingWorks) {
    const cleanImages = inc.images.filter((u) => isAllowedMediaUrl(u))
    if (cleanImages.length === 0) continue

    const match =
      byQatalogId.get(inc.qatalogId) ??
      byTitleKey.get(slugifyWorkTitle(inc.title, `obra-${inc.qatalogId}`))

    if (match) {
      matchedExistingSlugs.add(match.slug)
      const keepWebDescription =
        match.description &&
        (!inc.description || match.description.length > inc.description.length)
          ? match.description
          : inc.description
      const mergedTags = Array.from(new Set([...(match.tags ?? []), ...(inc.tags ?? [])]))

      const candidate = ArtworkSchema.safeParse({
        ...match,
        slug: match.slug,
        title: inc.title.slice(0, 160),
        year: inc.year,
        medium: (inc.medium || match.medium || 'Técnica mixta').slice(0, 120),
        dimensions: (inc.dimensions || match.dimensions || '').slice(0, 80),
        ...(inc.price !== undefined ? { price: inc.price } : {}),
        currency: inc.currency,
        sold: inc.sold,
        images: cleanImages,
        ...(keepWebDescription ? { description: keepWebDescription.slice(0, 4000) } : {}),
        tags: mergedTags,
        qatalogId: inc.qatalogId,
        source: 'qatalog' as const,
        ...(inc.series || match.series ? { series: (inc.series || match.series)!.slice(0, 120) } : {}),
        ...(inc.edition || match.edition
          ? { edition: (inc.edition || match.edition)!.slice(0, 120) }
          : {}),
      })

      if (candidate.success) {
        incomingBySlug.set(match.slug, candidate.data)
        updated += 1
      }
      continue
    }

    let baseSlug = slugifyWorkTitle(inc.title, `obra-${inc.qatalogId}`)
    if (usedSlugs.has(baseSlug)) {
      baseSlug = `${baseSlug}-${inc.qatalogId}`
    }
    let counter = 2
    let uniqueSlug = baseSlug
    while (usedSlugs.has(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${counter}`
      counter += 1
    }
    usedSlugs.add(uniqueSlug)

    const created = ArtworkSchema.safeParse({
      slug: uniqueSlug,
      title: inc.title.slice(0, 160),
      year: inc.year,
      medium: (inc.medium || 'Técnica mixta').slice(0, 120),
      dimensions: (inc.dimensions || '').slice(0, 80),
      ...(inc.price !== undefined ? { price: inc.price } : {}),
      currency: inc.currency,
      sold: inc.sold,
      images: cleanImages,
      ...(inc.description ? { description: inc.description.slice(0, 4000) } : {}),
      tags: inc.tags,
      qatalogId: inc.qatalogId,
      source: 'qatalog' as const,
      ...(inc.series ? { series: inc.series.slice(0, 120) } : {}),
      ...(inc.edition ? { edition: inc.edition.slice(0, 120) } : {}),
    })

    if (created.success) {
      newWorks.push(created.data)
      added += 1
    }
  }

  // Preserve the artist's existing order first (with updated Qatalog fields), then append newly added works
  const ordered: Artwork[] = []
  for (const existing of existingWorks) {
    if (matchedExistingSlugs.has(existing.slug)) {
      ordered.push(incomingBySlug.get(existing.slug) ?? existing)
    } else {
      ordered.push(existing)
    }
  }
  ordered.push(...newWorks)

  return { works: ordered, added, updated }
}

const GENERIC_BIO_SNIPPETS = [
  'comparte tu recorrido artístico',
  'escribe aquí tu biografía',
]

function isBlankOrPlaceholderBio(text: unknown): boolean {
  if (typeof text !== 'string') return true
  const clean = text.trim().toLowerCase()
  if (!clean) return true
  return GENERIC_BIO_SNIPPETS.some((s) => clean.includes(s))
}

/**
 * Enriches a SiteConfig with Qatalog profile, cover artwork, exhibitions, collections,
 * and contact channels without ever clobbering extended web bio or custom sections.
 */
export function enrichSiteConfigFromQatalog(
  config: SiteConfig,
  bundle: QatalogArtistBundle,
  mergedWorks: Artwork[]
): SiteConfig {
  const next = JSON.parse(JSON.stringify(config)) as SiteConfig
  const profile = bundle.profile
  const heroWork = mergedWorks.find((w) => w.featured && !w.hiddenFromWeb) ??
    mergedWorks.find((w) => !w.sold && !w.hiddenFromWeb) ??
    mergedWorks[0]

  const cleanWhatsapp = profile?.whatsapp?.replace(/\D/g, '') || ''
  const cleanIg = profile?.instagram?.replace(/^@+/, '').trim() || ''
  const avatarAllowed = profile?.avatarUrl && isAllowedMediaUrl(profile.avatarUrl) ? profile.avatarUrl : ''
  const heroImg = heroWork?.images[0] && isAllowedMediaUrl(heroWork.images[0]) ? heroWork.images[0] : ''

  if (!next.identity.coverImageUrl && heroImg) {
    next.identity.coverImageUrl = heroImg
  }
  if (!next.identity.ogImageUrl && (heroImg || avatarAllowed)) {
    next.identity.ogImageUrl = heroImg || avatarAllowed
  }

  if (cleanWhatsapp) {
    next.header = {
      layout: next.header?.layout ?? 'minimal',
      ...next.header,
      showWhatsappIcon: true,
      whatsappNumber: next.header?.whatsappNumber || cleanWhatsapp,
    }
    next.footer = {
      enabled: next.footer?.enabled ?? true,
      ...next.footer,
      whatsapp: next.footer?.whatsapp || cleanWhatsapp,
    }
  }

  if (cleanIg) {
    next.header = {
      layout: next.header?.layout ?? 'minimal',
      ...next.header,
      instagramHandle: next.header?.instagramHandle || cleanIg,
    }
    next.footer = {
      enabled: next.footer?.enabled ?? true,
      ...next.footer,
      instagram: next.footer?.instagram || cleanIg,
    }
  }

  const homePage = next.pages.find((p) => p.isHome) ?? next.pages[0]
  if (homePage) {
    for (const sec of homePage.sections) {
      if (sec.type === 'cover') {
        const subtitleParts = [profile?.discipline, profile?.location].filter(Boolean)
        if (!String(sec.content.subtitle ?? '').trim() && subtitleParts.length > 0) {
          sec.content.subtitle = subtitleParts.join(' · ')
        }
        if (!String(sec.content.ctaText ?? '').trim() && mergedWorks.length > 0) {
          sec.content.ctaText = 'Explorar obras'
          sec.content.ctaHref = '#artworks'
        }
        if (sec.variant === 'fullscreen' && !sec.content.imageUrl && !next.identity.coverImageUrl) {
          sec.variant = 'split'
        }
      }

      if (sec.type === 'artworks') {
        if (sec.content.showPrices === undefined) {
          sec.content.showPrices = profile?.priceVisibility === 'show'
        }
        if (sec.content.enableFilters === undefined && mergedWorks.length >= 4) {
          sec.content.enableFilters = true
        }
      }

      if (sec.type === 'bio') {
        if (!String(sec.content.heading ?? '').trim()) {
          sec.content.heading = 'Sobre el artista'
        }
        if (isBlankOrPlaceholderBio(sec.content.text) && profile?.bio) {
          sec.content.text = profile.bio
        }
        if (!String(sec.content.photoUrl ?? '').trim() && avatarAllowed) {
          sec.content.photoUrl = avatarAllowed
        }
        if (!String(sec.content.location ?? '').trim() && profile?.location) {
          sec.content.location = profile.location
        }
        if (!String(sec.content.discipline ?? '').trim() && profile?.discipline) {
          sec.content.discipline = profile.discipline
        }
      }

      if (sec.type === 'exhibitions' && bundle.exhibitions.length > 0) {
        const existingList = Array.isArray(sec.content.exhibitions)
          ? (sec.content.exhibitions as Array<{ title?: string; place?: string; year?: number | string; kind?: string }>)
          : []
        const seen = new Set(
          existingList.map((e) => `${String(e.title ?? '').toLowerCase()}|${String(e.year ?? '')}`)
        )
        const combined = [...existingList]
        for (const exh of bundle.exhibitions) {
          const key = `${exh.title.toLowerCase()}|${exh.year}`
          if (!seen.has(key)) {
            seen.add(key)
            combined.push(exh)
          }
        }
        sec.content.heading = String(sec.content.heading ?? '').trim() || 'Exposiciones y trayectoria'
        sec.content.exhibitions = combined
        sec.visible = true
      }

      if (sec.type === 'contact') {
        if (!String(sec.content.heading ?? '').trim()) {
          sec.content.heading = 'Contacto y estudio'
        }
        if (!String(sec.content.intro ?? '').trim()) {
          sec.content.intro =
            'Consultas sobre adquisición de obra disponible, encargos a medida y visitas al taller con cita previa.'
        }
        if (!String(sec.content.whatsapp ?? '').trim() && cleanWhatsapp) {
          sec.content.whatsapp = cleanWhatsapp
        }
        if (!String(sec.content.instagram ?? '').trim() && cleanIg) {
          sec.content.instagram = `@${cleanIg}`
        }
      }
    }
  }

  next.qatalog = {
    ...(profile?.handle ? { handle: profile.handle } : next.qatalog?.handle ? { handle: next.qatalog.handle } : {}),
    lastSyncedAt: new Date().toISOString(),
    syncedCount: mergedWorks.filter((w) => w.source === 'qatalog' || w.qatalogId).length,
    mode: bundle.mode,
  }

  return next
}
