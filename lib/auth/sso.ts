import { createHmac, timingSafeEqual } from 'crypto'
import { getStorageBackend } from '../db/backend'
import { upsertVerifiedAccount } from './accounts'
import {
  createAccountSessionTokens,
  getSessionUserFromTokens,
  type SessionTokens,
  type SessionUser,
} from './session'

const DEFAULT_ALLOWED_ORIGINS = ['https://quadro-nt.com', 'https://sites.quadro-nt.com']
const DEV_ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000']
const VALID_ONBOARDING_TEMPLATES = new Set(['minimal-gallery', 'editorial', 'immersive'])
const STUDIO_SLUG_PATH_RE = /^\/studio\/[a-z0-9-]+$/
const ONBOARDING_TEMPLATE_PATH_RE = /^\/onboarding\?template=(minimal-gallery|editorial|immersive)$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const RATE_LIMIT_MAX_ATTEMPTS = 20

type RateLimitEntry = {
  count: number
  resetAt: number
}

const ssoRateLimitStore = new Map<string, RateLimitEntry>()

export type QuadroSsoConfig = {
  allowedOrigins: string[]
  hubUrl: string
  qatalogUrl: string
}

export type SsoExchangeResult =
  | {
      ok: true
      user: SessionUser
      tokens: SessionTokens
    }
  | {
      ok: false
      status: 401 | 503
      code: string
      error: string
    }

/** Returns Quadro Hub / Qatalog SSO configuration from environment variables with safe defaults. */
export function getQuadroSsoConfig(): QuadroSsoConfig {
  const rawOrigins = process.env.QUADRO_SSO_ALLOWED_ORIGINS
  const parsedOrigins = (
    rawOrigins && rawOrigins.trim() ? rawOrigins.split(',') : DEFAULT_ALLOWED_ORIGINS
  )
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  const allowedOriginsSet = new Set(parsedOrigins)
  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of DEV_ALLOWED_ORIGINS) {
      allowedOriginsSet.add(devOrigin)
    }
  }

  const hubUrl = process.env.QUADRO_HUB_URL?.trim().replace(/\/+$/, '') || 'https://quadro-nt.com'
  const qatalogUrl =
    process.env.QUADRO_QATALOG_URL?.trim().replace(/\/+$/, '') || 'https://quadro-nt.com/qatalog'

  return {
    allowedOrigins: Array.from(allowedOriginsSet),
    hubUrl,
    qatalogUrl,
  }
}

/** Sanitizes a post-SSO `next` path, allowing only safe studio/onboarding relative routes. */
export function sanitizeSsoNextPath(
  rawNext: string | null | undefined,
  fallback = '/studio'
): string {
  if (typeof rawNext !== 'string' || !rawNext || CONTROL_CHAR_RE.test(rawNext)) {
    return fallback
  }

  const trimmed = rawNext.trim()
  if (!trimmed || !trimmed.startsWith('/')) {
    return fallback
  }

  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return fallback
  }

  const lower = trimmed.toLowerCase()
  if (
    lower.includes('http:') ||
    lower.includes('https:') ||
    lower.includes('javascript:') ||
    lower.includes('data:')
  ) {
    return fallback
  }

  if (trimmed === '/studio' || STUDIO_SLUG_PATH_RE.test(trimmed)) {
    return trimmed
  }

  if (trimmed === '/onboarding') {
    return trimmed
  }

  const templateMatch = trimmed.match(ONBOARDING_TEMPLATE_PATH_RE)
  if (templateMatch && VALID_ONBOARDING_TEMPLATES.has(templateMatch[1])) {
    return trimmed
  }

  return fallback
}

/** Returns whether legacy `/editor/<token>` URLs are allowed in this environment. */
export function isLegacyEditorTokenUrlAllowed(): boolean {
  if (process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL === 'true') {
    return true
  }
  if (process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL === 'false') {
    return false
  }
  return process.env.NODE_ENV !== 'production'
}

/** Checks and increments the per-IP rate limit for SSO token exchange (20 attempts / 5 min). */
export function checkSsoExchangeRateLimit(
  ip: string,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  const key = ip.trim() || 'unknown'
  const existing = ssoRateLimitStore.get(key)

  if (!existing || nowMs >= existing.resetAt) {
    ssoRateLimitStore.set(key, {
      count: 1,
      resetAt: nowMs + RATE_LIMIT_WINDOW_MS,
    })
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (existing.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000))
    return { allowed: false, retryAfterSeconds }
  }

  existing.count += 1
  return { allowed: true, retryAfterSeconds: 0 }
}

/** Clears all tracked SSO exchange rate-limit entries (intended for tests). */
export function resetSsoExchangeRateLimit(): void {
  ssoRateLimitStore.clear()
}

/** Longest lifetime the Quadro Hub may give a handoff token (its minting caps it at 600 s). */
export const QUADRO_HANDOFF_MAX_TTL_SECONDS = 600
const QUADRO_HANDOFF_LEEWAY_SECONDS = 30

export type QuadroHandoffClaims = { sub: string; email: string }

function decodeJwtSegment(segment: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/**
 * Verifies a handoff JWT minted by the Quadro Hub (commercial_sso_sign_handoff_jwt in
 * the shop): HS256 with the shared secret, matching iss and aud, unexpired with 30 s of
 * leeway, a lifetime of at most 600 s, and a verified email. Same rules as StoreFront.
 */
export function verifyQuadroHandoffJwt(
  token: string,
  options: { secret: string; issuer: string; audience: string; nowSeconds?: number }
): QuadroHandoffClaims | null {
  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((part) => !part)) return null
  const [encodedHeader, encodedPayload, signature] = parts

  const header = decodeJwtSegment(encodedHeader)
  if (header?.alg !== 'HS256') return null

  const expected = createHmac('sha256', options.secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null

  const claims = decodeJwtSegment(encodedPayload)
  if (!claims) return null

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  const { iss, aud, sub, email, email_verified: emailVerified, iat, exp } = claims
  const audiences = Array.isArray(aud) ? aud : [aud]
  if (iss !== options.issuer || !audiences.includes(options.audience)) return null
  if (typeof iat !== 'number' || typeof exp !== 'number') return null
  if (exp <= iat || exp - iat > QUADRO_HANDOFF_MAX_TTL_SECONDS) return null
  if (exp + QUADRO_HANDOFF_LEEWAY_SECONDS <= now || iat - QUADRO_HANDOFF_LEEWAY_SECONDS > now) return null
  if (emailVerified !== true) return null

  const cleanSub = typeof sub === 'string' ? sub.trim() : ''
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (!cleanSub || !cleanEmail) return null
  return { sub: cleanSub, email: cleanEmail }
}

/**
 * Exchanges a Quadro Hub handoff token for a Quadro Sites session, creating the account
 * on first use. In file mode (local development) it accepts a local session token instead.
 */
export async function exchangeQuadroSsoToken(
  params: { accessToken: string },
  baseDir?: string
): Promise<SsoExchangeResult> {
  const accessToken = typeof params.accessToken === 'string' ? params.accessToken.trim() : ''

  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      code: 'invalid_token',
      error: 'Token de acceso requerido.',
    }
  }

  if (!baseDir && getStorageBackend() === 'postgres') {
    const secret = process.env.QUADRO_COMMERCIAL_SSO_SECRET?.trim()
    if (!secret) {
      return {
        ok: false,
        status: 503,
        code: 'sso_not_configured',
        error: 'El acceso con cuenta Quadro no está disponible en este momento.',
      }
    }

    const claims = verifyQuadroHandoffJwt(accessToken, {
      secret,
      issuer: getQuadroSsoConfig().hubUrl,
      audience: process.env.QUADRO_SSO_AUDIENCE?.trim() || 'sites',
    })
    if (!claims) {
      return {
        ok: false,
        status: 401,
        code: 'invalid_token',
        error: 'Token inválido o expirado.',
      }
    }

    const account = await upsertVerifiedAccount(claims.email)
    const user: SessionUser = { id: account.id, email: account.email }
    return { ok: true, user, tokens: createAccountSessionTokens(user, account.sessionVersion) }
  }

  const resolved = await getSessionUserFromTokens(
    { accessToken },
    { allowRefresh: false, baseDir }
  )
  if (!resolved?.user) {
    return {
      ok: false,
      status: 401,
      code: 'invalid_token',
      error: 'Token inválido o expirado.',
    }
  }

  return {
    ok: true,
    user: resolved.user,
    tokens: { accessToken },
  }
}
