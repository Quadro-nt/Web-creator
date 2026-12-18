/**
 * @jest-environment node
 */
import { mkdtemp, readFile, rm } from 'fs/promises'
import os from 'os'
import path from 'path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'

const ACCESS_COOKIE = 'qs_access_token'
const REFRESH_COOKIE = 'qs_refresh_token'
const mockRevalidatePath = jest.fn()

jest.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}))

let signupPost: (req: Request) => Promise<Response>
let loginPost: (req: Request) => Promise<Response>
let logoutPost: () => Promise<Response>
let onboardingGet: (req: Request) => Promise<Response>
let onboardingPost: (req: Request) => Promise<Response>

function extractCookieHeader(response: Response): string {
  const getSetCookie = (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie
  const rawList = typeof getSetCookie === 'function' ? getSetCookie.call(response.headers) : []
  if (rawList.length > 0) {
    return rawList.map((entry) => entry.split(';')[0]).join('; ')
  }
  const single = response.headers.get('set-cookie')
  return single ? single.split(';')[0] : ''
}

describe('Auth & Onboarding API routes', () => {
  let tmpDir: string
  let cwdSpy: jest.SpiedFunction<typeof process.cwd>

  beforeAll(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'quadro-auth-onboarding-'))
    cwdSpy = jest.spyOn(process, 'cwd').mockReturnValue(tmpDir)

    const signupMod = await import('@/app/api/auth/signup/route')
    const loginMod = await import('@/app/api/auth/login/route')
    const logoutMod = await import('@/app/api/auth/logout/route')
    const onboardingMod = await import('@/app/api/onboarding/route')

    signupPost = signupMod.POST
    loginPost = loginMod.POST
    logoutPost = logoutMod.POST
    onboardingGet = onboardingMod.GET
    onboardingPost = onboardingMod.POST
  })

  beforeEach(() => {
    mockRevalidatePath.mockReset()
  })

  afterAll(async () => {
    cwdSpy.mockRestore()
    await rm(tmpDir, { recursive: true, force: true })
  })

  describe('POST /api/auth/signup', () => {
    it('returns 400 for invalid payload', async () => {
      const req = new Request('http://localhost:3000/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email', password: '123' }),
      })

      const res = await signupPost(req)
      expect(res.status).toBe(400)
      const data = (await res.json()) as { error?: string }
      expect(data.error).toBeTruthy()
    })

    it('creates account, sets session cookie and redirects to onboarding with template', async () => {
      const req = new Request('http://localhost:3000/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'artista@quadro.test',
          password: 'password123',
          template: 'editorial',
        }),
      })

      const res = await signupPost(req)
      expect(res.status).toBe(200)
      const data = (await res.json()) as {
        ok: boolean
        needsEmailConfirmation: boolean
        redirectTo: string
      }
      expect(data).toEqual({
        ok: true,
        needsEmailConfirmation: false,
        redirectTo: '/onboarding?template=editorial',
      })
      expect(res.headers.get('set-cookie')).toContain(`${ACCESS_COOKIE}=`)
    })

    it('returns 409 when email already exists', async () => {
      const req = new Request('http://localhost:3000/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'artista@quadro.test',
          password: 'password123',
        }),
      })

      const res = await signupPost(req)
      expect(res.status).toBe(409)
      const data = (await res.json()) as { error: string }
      expect(data.error).toMatch(/existe/i)
    })
  })

  describe('POST /api/auth/login & POST /api/auth/logout', () => {
    it('returns 401 on wrong password', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'artista@quadro.test',
          password: 'wrong-password',
        }),
      })

      const res = await loginPost(req)
      expect(res.status).toBe(401)
    })

    it('logs in user without site and redirects to /onboarding', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'artista@quadro.test',
          password: 'password123',
        }),
      })

      const res = await loginPost(req)
      expect(res.status).toBe(200)
      const data = (await res.json()) as { ok: boolean; redirectTo: string }
      expect(data).toEqual({ ok: true, redirectTo: '/onboarding' })
      expect(res.headers.get('set-cookie')).toContain(`${ACCESS_COOKIE}=`)
    })

    it('clears session cookies on logout', async () => {
      const res = await logoutPost()
      expect(res.status).toBe(200)
      const data = (await res.json()) as { ok: boolean }
      expect(data).toEqual({ ok: true })
      const setCookie = res.headers.get('set-cookie') ?? ''
      expect(setCookie).toContain(`${ACCESS_COOKIE}=`)
      expect(setCookie).toContain(`${REFRESH_COOKIE}=`)
      expect(setCookie).toContain('Max-Age=0')
    })
  })

  describe('GET /api/onboarding & POST /api/onboarding', () => {
    it('checks slug availability and rejects reserved www slug', async () => {
      const okRes = await onboardingGet(new Request('http://localhost:3000/api/onboarding?slug=mi-taller'))
      expect(okRes.status).toBe(200)
      expect(await okRes.json()).toEqual({ available: true, normalizedSlug: 'mi-taller' })

      const reservedRes = await onboardingGet(new Request('http://localhost:3000/api/onboarding?slug=www'))
      expect(reservedRes.status).toBe(200)
      const reservedData = (await reservedRes.json()) as {
        available: boolean
        normalizedSlug: string
        reason?: string
      }
      expect(reservedData.available).toBe(false)
      expect(reservedData.normalizedSlug).toBe('www')
      expect(reservedData.reason).toBeTruthy()
    })

    it('returns 401 when unauthenticated', async () => {
      const req = new Request('http://localhost:3000/api/onboarding', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Mi Taller',
          slug: 'mi-taller',
          template: 'minimal-gallery',
        }),
      })

      const res = await onboardingPost(req)
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'Debes iniciar sesión para crear tu sitio' })
    })

    it('creates multiple sites for the same user, rejects duplicate global slug with 409, and login redirects to /studio', async () => {
      const loginRes = await loginPost(
        new Request('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'artista@quadro.test',
            password: 'password123',
          }),
        })
      )
      const cookieHeader = extractCookieHeader(loginRes)
      expect(cookieHeader).toContain(`${ACCESS_COOKIE}=`)

      const createRes = await onboardingPost(
        new Request('http://localhost:3000/api/onboarding', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
          },
          body: JSON.stringify({
            displayName: 'Taller Norte',
            slug: 'taller-norte',
            template: 'editorial',
            whatsappNumber: '+5491122334455',
          }),
        })
      )

      expect(createRes.status).toBe(200)
      expect(await createRes.json()).toEqual({
        ok: true,
        slug: 'taller-norte',
        redirectTo: '/studio/taller-norte',
      })
      expect(mockRevalidatePath).toHaveBeenCalledWith('/sites/taller-norte', 'layout')
      expect(mockRevalidatePath).toHaveBeenCalledWith('/studio')

      const publishedRaw = await readFile(
        path.join(tmpDir, 'data', 'artists', 'taller-norte', 'config.published.json'),
        'utf-8'
      )
      expect(JSON.parse(publishedRaw)).toMatchObject({
        template: 'editorial',
        identity: { siteTitle: 'Taller Norte' },
      })

      const secondSiteRes = await onboardingPost(
        new Request('http://localhost:3000/api/onboarding', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
          },
          body: JSON.stringify({
            displayName: 'Otro Taller',
            slug: 'otro-taller',
            template: 'minimal-gallery',
          }),
        })
      )
      expect(secondSiteRes.status).toBe(200)
      expect(await secondSiteRes.json()).toEqual({
        ok: true,
        slug: 'otro-taller',
        redirectTo: '/studio/otro-taller',
      })

      const duplicateSlugRes = await onboardingPost(
        new Request('http://localhost:3000/api/onboarding', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
          },
          body: JSON.stringify({
            displayName: 'Repetido',
            slug: 'taller-norte',
            template: 'minimal-gallery',
          }),
        })
      )
      expect(duplicateSlugRes.status).toBe(409)

      const loginAfterRes = await loginPost(
        new Request('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'artista@quadro.test',
            password: 'password123',
          }),
        })
      )
      expect(loginAfterRes.status).toBe(200)
      expect(await loginAfterRes.json()).toEqual({ ok: true, redirectTo: '/studio' })
    })
  })
})
