import { NextResponse } from 'next/server'
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_MAX_AGE_SECONDS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_MAX_AGE_SECONDS,
  buildSessionCookieOptions,
} from '@/lib/auth/session'
import {
  checkSsoExchangeRateLimit,
  exchangeSupabaseAccessToken,
  sanitizeSsoNextPath,
} from '@/lib/auth/sso'
import { getArtistsByUserId } from '@/lib/onboarding/artist-onboarding'

export async function POST(request: Request) {
  const forwardedFor = request.headers.get('x-forwarded-for')
  const ip = forwardedFor?.split(',')[0]?.trim() || 'unknown'
  const rateLimit = checkSsoExchangeRateLimit(ip)

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: 'rate_limited',
        error: 'Demasiados intentos de inicio de sesión. Intenta nuevamente en unos minutos.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSeconds),
        },
      }
    )
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, code: 'invalid_json', error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    )
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json(
      { ok: false, code: 'invalid_request', error: 'access_token es requerido.' },
      { status: 400 }
    )
  }

  const body = rawBody as {
    access_token?: unknown
    refresh_token?: unknown
    next?: unknown
  }

  if (typeof body.access_token !== 'string' || !body.access_token.trim()) {
    return NextResponse.json(
      { ok: false, code: 'invalid_request', error: 'access_token es requerido.' },
      { status: 400 }
    )
  }

  const accessToken = body.access_token.trim()
  const refreshToken =
    typeof body.refresh_token === 'string' && body.refresh_token.trim()
      ? body.refresh_token.trim()
      : undefined
  const rawNext = typeof body.next === 'string' ? body.next : undefined

  const result = await exchangeSupabaseAccessToken({ accessToken, refreshToken })
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, error: result.error },
      { status: result.status }
    )
  }

  const artists = await getArtistsByUserId(result.user.id)
  const redirectTo =
    artists.length > 0 ? sanitizeSsoNextPath(rawNext, '/studio') : '/onboarding'

  const response = NextResponse.json({
    ok: true,
    user: result.user,
    redirectTo,
  })

  response.cookies.set(
    ACCESS_COOKIE,
    result.tokens.accessToken,
    buildSessionCookieOptions(ACCESS_COOKIE_MAX_AGE_SECONDS)
  )
  if (result.tokens.refreshToken) {
    response.cookies.set(
      REFRESH_COOKIE,
      result.tokens.refreshToken,
      buildSessionCookieOptions(REFRESH_COOKIE_MAX_AGE_SECONDS)
    )
  }

  return response
}
