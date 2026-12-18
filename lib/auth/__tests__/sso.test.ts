/**
 * @jest-environment node
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, jest } from '@jest/globals'

type ExchangeResult = Awaited<ReturnType<typeof import('../sso').exchangeQuadroSsoToken>>
const mockExchange = jest.fn<(params: { accessToken: string }) => Promise<ExchangeResult>>()
const mockGetArtistsByUserId = jest.fn<(userId: string) => Promise<Array<{ slug: string }>>>()

jest.mock('../../onboarding/artist-onboarding', () => {
  const actual = jest.requireActual<typeof import('../../onboarding/artist-onboarding')>(
    '../../onboarding/artist-onboarding'
  )
  return {
    ...actual,
    getArtistsByUserId: (userId: string) => mockGetArtistsByUserId(userId),
  }
})

jest.mock('../sso', () => {
  const actual = jest.requireActual<typeof import('../sso')>('../sso')
  return {
    ...actual,
    exchangeQuadroSsoToken: (params: { accessToken: string }) => mockExchange(params),
  }
})

let ssoMod: typeof import('../sso')
let ssoExchangeRoute: typeof import('../../../app/api/auth/sso-exchange/route')

const ORIGINAL_ENV = { ...process.env }

beforeAll(async () => {
  ssoMod = await import('../sso')
  ssoExchangeRoute = await import('../../../app/api/auth/sso-exchange/route')
})

beforeEach(() => {
  jest.clearAllMocks()
  ssoMod.resetSsoExchangeRateLimit()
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

  const invalid: ExchangeResult = {
    ok: false,
    status: 401,
    code: 'invalid_token',
    error: 'Token inválido o expirado.',
  }

  it('returns 200, sets an HttpOnly session cookie, and redirects existing artist to sanitized next', async () => {
    mockExchange.mockResolvedValue({
      ok: true,
      user: { id: 'user-1', email: 'luna@quadro-nt.com' },
      tokens: { accessToken: 'session-token' }, // squad:allow-secret
    })
    mockGetArtistsByUserId.mockResolvedValue([{ slug: 'luna-vega' }])

    const res = await ssoExchangeRoute.POST(
      makePostRequest({
        access_token: 'hub-handoff-token', // squad:allow-secret
        next: '/studio/luna-vega',
      })
    )

    expect(mockExchange).toHaveBeenCalledWith({ accessToken: 'hub-handoff-token' }) // squad:allow-secret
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
    expect(setCookieHeader).toContain('qs_access_token=session-token')
    expect(setCookieHeader).not.toContain('qs_refresh_token')
    expect(setCookieHeader.toLowerCase()).toContain('httponly')
  })

  it('redirects user with no artists to /onboarding even when next is provided', async () => {
    mockExchange.mockResolvedValue({
      ok: true,
      user: { id: 'user-new', email: 'nuevo@quadro-nt.com' },
      tokens: { accessToken: 'session-token' }, // squad:allow-secret
    })
    mockGetArtistsByUserId.mockResolvedValue([])

    const res = await ssoExchangeRoute.POST(
      makePostRequest({
        access_token: 'hub-handoff-token', // squad:allow-secret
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

    const missingTokenRes = await ssoExchangeRoute.POST(makePostRequest({ next: '/studio' }))
    expect(missingTokenRes.status).toBe(400)

    const emptyTokenRes = await ssoExchangeRoute.POST(makePostRequest({ access_token: '   ' }))
    expect(emptyTokenRes.status).toBe(400)
  })

  it('returns the exchange error status and code, without cookies', async () => {
    mockExchange.mockResolvedValueOnce(invalid)
    const invalidRes = await ssoExchangeRoute.POST(makePostRequest({ access_token: 'bad-token' }))
    expect(invalidRes.status).toBe(401)
    expect(await invalidRes.json()).toMatchObject({ ok: false, code: 'invalid_token' })
    expect(invalidRes.headers.get('set-cookie')).toBeNull()

    mockExchange.mockResolvedValueOnce({
      ok: false,
      status: 503,
      code: 'sso_not_configured',
      error: 'El acceso con cuenta Quadro no está disponible en este momento.',
    })
    const unconfiguredRes = await ssoExchangeRoute.POST(makePostRequest({ access_token: 'tok' }))
    expect(unconfiguredRes.status).toBe(503)
    expect(await unconfiguredRes.json()).toMatchObject({ ok: false, code: 'sso_not_configured' })
  })

  it('returns 429 rate_limited after 20 attempts from the same IP', async () => {
    mockExchange.mockResolvedValue(invalid)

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
