import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Artwork } from '@/lib/schemas/works.schema'

const MAX_SKEW_SECONDS = 300

export function getQuadroHubOrigin(): string {
  return (process.env.QUADRO_HUB_URL?.trim() || 'https://quadro-nt.com').replace(/\/+$/, '')
}

export function getSitesS2sSecret(): string {
  return (
    process.env.QUADRO_COMMERCIAL_SSO_SECRET?.trim() ||
    process.env.QUADRO_SITES_SYNC_SECRET?.trim() ||
    ''
  )
}

export function signSitesCheckoutBody(secret: string, ts: number, rawBody: string): string {
  const mac = createHmac('sha256', secret)
    .update(`sites-checkout-v1:${ts}:${rawBody}`)
    .digest('hex')
  return `sha256=${mac}`
}

export function verifySitesCheckoutBody(params: {
  secret: string
  rawTs: string
  rawBody: string
  rawSignature: string
  now?: number
}): { ok: true } | { ok: false; status: number; error: string } {
  const secret = params.secret.trim()
  if (!secret) {
    return { ok: false, status: 503, error: 'S2S secret not configured' }
  }
  const tsStr = params.rawTs.trim()
  if (!/^\d+$/.test(tsStr)) {
    return { ok: false, status: 401, error: 'Invalid timestamp' }
  }
  const ts = Number.parseInt(tsStr, 10)
  const now = params.now ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - ts) > MAX_SKEW_SECONDS) {
    return { ok: false, status: 401, error: 'Expired timestamp' }
  }

  const sig = params.rawSignature.trim()
  if (!sig.startsWith('sha256=') || sig.length !== 71) {
    return { ok: false, status: 401, error: 'Malformed signature' }
  }

  const expected = signSitesCheckoutBody(secret, ts, params.rawBody)
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Invalid signature' }
  }

  return { ok: true }
}

/**
 * Determines whether an artwork is a multi-copy edition/series (should NOT auto-mark sold)
 * versus a unique original work (auto-marks sold immediately on payment).
 */
export function inferIsEdition(work: Pick<Artwork, 'isEdition' | 'edition'>): boolean {
  if (work.isEdition === true) return true
  if (work.isEdition === false) return false

  const raw = (work.edition ?? '').trim().toLowerCase()
  if (!raw) return false
  if (/\b(unica|única|original|1\s*\/\s*1|pieza\s+unica|pieza\s+única)\b/i.test(raw)) {
    return false
  }
  if (/\b(edici[oó]n|serie|tiraje|copias|ejemplares|print|litograf|serigraf)\b/i.test(raw)) {
    return true
  }
  const slashMatch = raw.match(/\b\d+\s*\/\s*(\d+)\b/)
  if (slashMatch && Number.parseInt(slashMatch[1], 10) > 1) {
    return true
  }
  return false
}

export function absolutizeSiteAssetUrl(rawUrl: string, siteOrigin: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const base = siteOrigin.replace(/\/+$/, '')
  return `${base}/${trimmed.replace(/^\/+/, '')}`
}

export type PayoutProfileData = {
  payout_method: 'bank_transfer' | 'yape_plin'
  bank_name: string
  account_number: string
  cci: string
  wallet_phone: string
  account_holder_name: string
  document_type: 'DNI' | 'RUC' | 'CE' | 'PASAPORTE'
  document_number: string
  updated_at?: string
}

export type SitesSaleRecord = {
  order_id: number
  artist_slug: string
  artwork_slug: string
  artwork_title: string
  currency: 'USD' | 'PEN'
  artwork_price_cents: number
  shipping_cents: number
  platform_fee_cents: number
  artist_net_payout_cents: number
  total_cents: number
  delivery_mode: string
  buyer_name: string
  payout_status: string
  paid_at: string | null
}

async function signedHubPost<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const secret = getSitesS2sSecret()
  if (!secret) {
    throw new Error('Configuración de pagos de Quadro no disponible en el servidor.')
  }

  const rawBody = JSON.stringify(payload)
  const ts = Math.floor(Date.now() / 1000)
  const sig = signSitesCheckoutBody(secret, ts, rawBody)

  const res = await fetch(`${getQuadroHubOrigin()}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Quadro-Sites-Ts': String(ts),
      'X-Quadro-Sites-Signature': sig,
    },
    body: rawBody,
    cache: 'no-store',
  })

  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Error ${res.status} al conectar con Quadro`)
  }
  return data
}

export async function createQuadroCheckoutSession(params: {
  artistSlug: string
  artistName: string
  artistEmail: string
  artwork: Artwork
  siteOrigin: string
  returnUrl: string
}): Promise<{ token: string; checkoutUrl: string }> {
  const priceCents = Math.round((params.artwork.price ?? 0) * 100)
  if (priceCents <= 0) {
    throw new Error('Esta obra no tiene precio configurado para compra directa.')
  }

  const imageUrl = params.artwork.images[0]
    ? absolutizeSiteAssetUrl(params.artwork.images[0], params.siteOrigin)
    : ''

  const out = await signedHubPost<{
    ok: true
    token: string
    checkout_url: string
  }>('/api/sites_checkout/session.php', {
    artist_slug: params.artistSlug,
    artist_name: params.artistName,
    artist_email: params.artistEmail,
    artwork_slug: params.artwork.slug,
    qatalog_artwork_id: params.artwork.qatalogId ?? 0,
    artwork_title: params.artwork.title,
    artwork_year: params.artwork.year,
    artwork_medium: params.artwork.medium,
    artwork_dimensions: params.artwork.dimensions,
    artwork_image_url: imageUrl,
    is_edition: inferIsEdition(params.artwork),
    currency: params.artwork.currency,
    artwork_price_cents: priceCents,
    return_url: params.returnUrl,
  })

  return { token: out.token, checkoutUrl: out.checkout_url }
}

export async function getArtistPayoutAndSales(email: string): Promise<{
  profile: PayoutProfileData | null
  platform_fee_percent: number
  sales: SitesSaleRecord[]
}> {
  return signedHubPost('/api/free/sites_payout_profile.php', {
    action: 'get',
    email,
  })
}

export async function saveArtistPayoutProfile(
  email: string,
  profile: Omit<PayoutProfileData, 'updated_at'>
): Promise<{
  profile: PayoutProfileData | null
  platform_fee_percent: number
  sales: SitesSaleRecord[]
}> {
  return signedHubPost('/api/free/sites_payout_profile.php', {
    action: 'save',
    email,
    profile,
  })
}
