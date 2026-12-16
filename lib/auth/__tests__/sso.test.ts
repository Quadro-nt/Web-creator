/**
 * @jest-environment node
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, jest } from '@jest/globals'

const mockGetStorageBackend = jest.fn<() => 'file' | 'cloud'>(() => 'cloud')
const mockGetUser = jest.fn<
  (token: string) => Promise<{
    data: {
      user: {
        id: string
        email?: string
        email_confirmed_at?: string | null
        confirmed_at?: string | null
        user_metadata?: { email_verified?: boolean }
      } | null
    }
    error: { message: string } | null
  }>
>()
const mockGetArtistsByUserId = jest.fn<(userId: string) => Promise<Array<{ slug: string }>>>()
const mockCreateGoogleOAuthRedirect = jest.fn<
  (params: { redirectTo: string }) => Promise<
    | { ok: true; url: string; pkceCookies: Array<{ name: string; value: string }> }
    | { ok: false; error: string }
  >
>()
const mockExchangeOAuthCode = jest.fn<
  (params: { code: string; pkceCookies: Array<{ name: string; value: string }> }) => Promise<
    | {
        ok: true
        user: { id: string; email: string }
        tokens: { accessToken: string; refreshToken?: string }
      }
    | { ok: false; error: string }
  >
>()

jest.mock('../../cloud/supabase-client', () => {
  const actual = jest.requireActual<typeof import('../../cloud/supabase-client')>(
    '../../cloud/supabase-client'
  )
  return {
    ...actual,
    getStorageBackend: () => mockGetStorageBackend(),
    createSupabaseAuthClient: () => ({
      auth: {
        getUser: (token: string) => mockGetUser(token),
      },
    }),
  }
})

jest.mock('../../onboarding/artist-onboarding', () => {
  const actual = jest.requireActual<typeof import('../../onboarding/artist-onboarding')>(
    '../../onboarding/artist-onboarding'
  )
  return {
    ...actual,
    getArtistsByUserId: (userId: string) => mockGetArtistsByUserId(userId),
  }
})

jest.mock('../session', () => {
  const actual = jest.requireActual<typeof import('../session')>('../session')
  return {
    ...actual,
    createGoogleOAuthRedirect: (params: { redirectTo: string }) =>
      mockCreateGoogleOAuthRedirect(params),
    exchangeOAuthCode: (params: {
      code: string
      pkceCookies: Array<{ name: string; value: string }>
    }) => mockExchangeOAuthCode(params),
  }
})

let ssoMod: typeof import('../sso')
let ssoExchangeRoute: typeof import('../../../app/api/auth/sso-exchange/route')
let oauthGoogleRoute: typeof import('../../../app/api/auth/oauth/google/route')
let oauthCallbackRoute: typeof import('../../../app/api/auth/callback/route')

const ORIGINAL_ENV = { ...process.env }

beforeAll(async () => {
  ssoMod = await import('../sso')
  ssoExchangeRoute = await import('../../../app/api/auth/sso-exchange/route')
  oauthGoogleRoute = await import('../../../app/api/auth/oauth/google/route')
  oauthCallbackRoute = await import('../../../app/api/auth/callback/route')
})

beforeEach(() => {
  jest.clearAllMocks()
  ssoMod.resetSsoExchangeRateLimit()
  mockGetStorageBackend.mockReturnValue('cloud')
  mockGetArtistsByUserId.mockResolvedValue([{ slug: 'luna-vega' }])
})

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

function setNodeEnv(value: string | undefined) {
  const env = process.env as Record<string, string | undefined>
  if (value === undefined) {
    delete env.NODE_ENV
  } else {
    env.NODE_ENV = value
  }
}

describe('getQuadroSsoConfig', () => {
  it('returns default production origins plus localhost in non-production', () => {
    delete process.env.QUADRO_SSO_ALLOWED_ORIGINS
    delete process.env.QUADRO_HUB_URL
    delete process.env.QUADRO_QATALOG_URL
    setNodeEnv('development')

    const cfg = ssoMod.getQuadroSsoConfig()
    expect(cfg.allowedOrigins).toEqual([
      'https://quadro-nt.com',
      'https://sites.quadro-nt.com',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ])
    expect(cfg.hubUrl).toBe('https://quadro-nt.com')
    expect(cfg.qatalogUrl).toBe('https://quadro-nt.com/qatalog')
  })

  it('respects custom env vars and omits dev origins in production', () => {
    process.env.QUADRO_SSO_ALLOWED_ORIGINS = 'https://hub.example.com/ , https://sites.example.com'
    process.env.QUADRO_HUB_URL = 'https://hub.example.com/'
    process.env.QUADRO_QATALOG_URL = 'https://hub.example.com/qatalog/'
    setNodeEnv('production')

    const cfg = ssoMod.getQuadroSsoConfig()
    expect(cfg.allowedOrigins).toEqual(['https://hub.example.com', 'https://sites.example.com'])
    expect(cfg.hubUrl).toBe('https://hub.example.com')
    expect(cfg.qatalogUrl).toBe('https://hub.example.com/qatalog')
  })
})

describe('sanitizeSsoNextPath', () => {
  it('allows /studio, /studio/<slug>, /onboarding, and /onboarding?template=...', () => {
    expect(ssoMod.sanitizeSsoNextPath('/studio')).toBe('/studio')
    expect(ssoMod.sanitizeSsoNextPath('/studio/luna-vega')).toBe('/studio/luna-vega')
    expect(ssoMod.sanitizeSsoNextPath('/studio/artist-01')).toBe('/studio/artist-01')
    expect(ssoMod.sanitizeSsoNextPath('/onboarding')).toBe('/onboarding')
    expect(ssoMod.sanitizeSsoNextPath('/onboarding?template=minimal-gallery')).toBe(
      '/onboarding?template=minimal-gallery'
    )
    expect(ssoMod.sanitizeSsoNextPath('/onboarding?template=editorial')).toBe(
      '/onboarding?template=editorial'
    )
    expect(ssoMod.sanitizeSsoNextPath('/onboarding?template=immersive')).toBe(
      '/onboarding?template=immersive'
    )
  })

  it('rejects open redirects, schemes, backslashes, control chars, and disallowed paths', () => {
    const invalidInputs = [
      null,
      undefined,
      '',
      '   ',
      '//evil.com',
      '/\\evil.com',
      'https://evil.com/studio',
      'http://evil.com',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '/studio\n/evil',
      '/studio/luna-vega\r',
      '/studio/Luna_Vega',
      '/studio/a/b',
      '/editor/token-123',
      '/onboarding?template=unknown',
      '/onboarding?foo=bar',
      '/login',
      'studio',
    ]

    for (const input of invalidInputs) {
      expect(ssoMod.sanitizeSsoNextPath(input, '/studio')).toBe('/studio')
    }
    expect(ssoMod.sanitizeSsoNextPath('https://evil.com', '')).toBe('')
  })
})

describe('isLegacyEditorTokenUrlAllowed', () => {
  it('respects explicit ALLOW_LEGACY_EDITOR_TOKEN_URL overrides and NODE_ENV default', () => {
    setNodeEnv('production')
    process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL = 'true'
    expect(ssoMod.isLegacyEditorTokenUrlAllowed()).toBe(true)

    setNodeEnv('development')
    process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL = 'false'
    expect(ssoMod.isLegacyEditorTokenUrlAllowed()).toBe(false)

    delete process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL
    setNodeEnv('production')
    expect(ssoMod.isLegacyEditorTokenUrlAllowed()).toBe(false)

    setNodeEnv('development')
    expect(ssoMod.isLegacyEditorTokenUrlAllowed()).toBe(true)
  })
})

describe('checkSsoExchangeRateLimit', () => {
  it('allows up to 20 attempts in 5 minutes and blocks the 21st until reset', () => {
    const baseMs = 1_700_000_000_000
    for (let i = 0; i < 20; i += 1) {
      const check = ssoMod.checkSsoExchangeRateLimit('203.0.113.10', baseMs + i * 100)
      expect(check.allowed).toBe(true)
      expect(check.retryAfterSeconds).toBe(0)
    }

    const blocked = ssoMod.checkSsoExchangeRateLimit('203.0.113.10', baseMs + 5000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0)

    const otherIp = ssoMod.checkSsoExchangeRateLimit('203.0.113.11', baseMs + 5000)
    expect(otherIp.allowed).toBe(true)

    const afterWindow = ssoMod.checkSsoExchangeRateLimit('203.0.113.10', baseMs + 5 * 60 * 1000)
    expect(afterWindow.allowed).toBe(true)

    ssoMod.resetSsoExchangeRateLimit()
    const afterReset = ssoMod.checkSsoExchangeRateLimit('203.0.113.10', baseMs + 5000)
    expect(afterReset.allowed).toBe(true)
  })
})

describe('POST /api/auth/sso-exchange', () => {
  function makePostRequest(body: unknown, ip = '198.51.100.42') {
    return new Request('https://sites.quadro-nt.com/api/auth/sso-exchange', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': `${ip}, 10.0.0.1`,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  }

  it('returns 200, sets HttpOnly cookies, and redirects existing artist to sanitized next', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'user-1',
          email: 'luna@quadro-nt.com',
          email_confirmed_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
    })
    mockGetArtistsByUserId.mockResolvedValue([{ slug: 'luna-vega' }])

    const res = await ssoExchangeRoute.POST(
      makePostRequest({
        access_token: 'valid-access-token', // squad:allow-secret
        refresh_token: 'valid-refresh-token', // squad:allow-secret
        next: '/studio/luna-vega',
      })
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      ok: boolean
      user: { id: string; email: string }
      redirectTo: string
    }
    expect(json).toEqual({
      ok: true,
      user: { id: 'user-1', email: 'luna@quadro-nt.com' },
      redirectTo: '/studio/luna-vega',
    })

    const setCookieHeader = res.headers.get('set-cookie') ?? ''
    expect(setCookieHeader).toContain('qs_access_token=valid-access-token')
    expect(setCookieHeader).toContain('qs_refresh_token=valid-refresh-token')
    expect(setCookieHeader.toLowerCase()).toContain('httponly')
  })

  it('redirects user with no artists to /onboarding even when next is provided', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'user-new',
          email: 'nuevo@quadro-nt.com',
          user_metadata: { email_verified: true },
        },
      },
      error: null,
    })
    mockGetArtistsByUserId.mockResolvedValue([])

    const res = await ssoExchangeRoute.POST(
      makePostRequest({
        access_token: 'valid-access-token', // squad:allow-secret
        next: '/studio/luna-vega',
      })
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as { ok: boolean; redirectTo: string }
    expect(json.ok).toBe(true)
    expect(json.redirectTo).toBe('/onboarding')
  })

  it('returns 400 when JSON is invalid or access_token is missing', async () => {
    const badJsonRes = await ssoExchangeRoute.POST(makePostRequest('{not-json'))
    expect(badJsonRes.status).toBe(400)

    const missingTokenRes = await ssoExchangeRoute.POST(makePostRequest({ refresh_token: 'x' }))
    expect(missingTokenRes.status).toBe(400)

    const emptyTokenRes = await ssoExchangeRoute.POST(makePostRequest({ access_token: '   ' }))
    expect(emptyTokenRes.status).toBe(400)
  })

  it('returns 401 for invalid token and 401 email_not_verified for unverified email', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'Invalid JWT' },
    })

    const invalidRes = await ssoExchangeRoute.POST(
      makePostRequest({ access_token: 'bad-token' })
    )
    expect(invalidRes.status).toBe(401)
    const invalidJson = (await invalidRes.json()) as { ok: boolean; code: string }
    expect(invalidJson.ok).toBe(false)
    expect(invalidJson.code).toBe('invalid_token')

    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          id: 'user-unverified',
          email: 'unverified@quadro-nt.com',
          email_confirmed_at: null,
          confirmed_at: null,
          user_metadata: { email_verified: false },
        },
      },
      error: null,
    })

    const unverifiedRes = await ssoExchangeRoute.POST(
      makePostRequest({ access_token: 'unverified-token' }) // squad:allow-secret
    )
    expect(unverifiedRes.status).toBe(401)
    const unverifiedJson = (await unverifiedRes.json()) as { ok: boolean; code: string }
    expect(unverifiedJson.ok).toBe(false)
    expect(unverifiedJson.code).toBe('email_not_verified')
  })

  it('returns 429 rate_limited after 20 attempts from the same IP', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid JWT' },
    })

    for (let i = 0; i < 20; i += 1) {
      await ssoExchangeRoute.POST(makePostRequest({ access_token: 'tok' }, '203.0.113.77'))
    }

    const limitedRes = await ssoExchangeRoute.POST(
      makePostRequest({ access_token: 'tok' }, '203.0.113.77')
    )
    expect(limitedRes.status).toBe(429)
    const limitedJson = (await limitedRes.json()) as { ok: boolean; code: string }
    expect(limitedJson.ok).toBe(false)
    expect(limitedJson.code).toBe('rate_limited')
  })
})

describe('OAuth Google & Callback safe ?next= handling', () => {
  it('propagates valid ?next= in oauth/google and strips unsafe ?next=', async () => {
    mockCreateGoogleOAuthRedirect.mockResolvedValue({
      ok: true,
      url: 'https://accounts.google.com/o/oauth2/auth',
      pkceCookies: [],
    })

    await oauthGoogleRoute.GET(
      new Request(
        'https://sites.quadro-nt.com/api/auth/oauth/google?template=editorial&next=/studio/luna-vega'
      )
    )
    expect(mockCreateGoogleOAuthRedirect).toHaveBeenLastCalledWith({
      redirectTo:
        'https://sites.quadro-nt.com/api/auth/callback?template=editorial&next=%2Fstudio%2Fluna-vega',
    })

    await oauthGoogleRoute.GET(
      new Request('https://sites.quadro-nt.com/api/auth/oauth/google?next=https://evil.com')
    )
    expect(mockCreateGoogleOAuthRedirect).toHaveBeenLastCalledWith({
      redirectTo: 'https://sites.quadro-nt.com/api/auth/callback',
    })
  })

  it('uses sanitized ?next= in callback for existing artists and falls back on unsafe ?next=', async () => {
    mockExchangeOAuthCode.mockResolvedValue({
      ok: true,
      user: { id: 'user-1', email: 'luna@quadro-nt.com' },
      tokens: { accessToken: 'tok-1', refreshToken: 'ref-1' },
    })
    mockGetArtistsByUserId.mockResolvedValue([{ slug: 'luna-vega' }])

    const safeRes = await oauthCallbackRoute.GET(
      new Request(
        'https://sites.quadro-nt.com/api/auth/callback?code=abc&next=%2Fstudio%2Fluna-vega'
      )
    )
    expect(safeRes.status).toBe(307)
    expect(safeRes.headers.get('location')).toBe(
      'https://sites.quadro-nt.com/studio/luna-vega'
    )

    const unsafeRes = await oauthCallbackRoute.GET(
      new Request(
        'https://sites.quadro-nt.com/api/auth/callback?code=abc&next=//evil.com'
      )
    )
    expect(unsafeRes.status).toBe(307)
    expect(unsafeRes.headers.get('location')).toBe('https://sites.quadro-nt.com/studio')
  })

  it('keeps /onboarding for users without artists even when ?next= is passed to callback', async () => {
    mockExchangeOAuthCode.mockResolvedValue({
      ok: true,
      user: { id: 'user-new', email: 'new@quadro-nt.com' },
      tokens: { accessToken: 'tok-2' },
    })
    mockGetArtistsByUserId.mockResolvedValue([])

    const res = await oauthCallbackRoute.GET(
      new Request(
        'https://sites.quadro-nt.com/api/auth/callback?code=abc&template=immersive&next=/studio/luna-vega'
      )
    )
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(
      'https://sites.quadro-nt.com/onboarding?template=immersive'
    )
  })
})
