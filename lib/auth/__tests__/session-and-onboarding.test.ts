/**
 * @jest-environment node
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals'
import { mkdtemp, readFile, rm } from 'fs/promises'
import os from 'os'
import path from 'path'
import { SiteConfigSchema } from '../../schemas/site-config.schema'

let reservedSlugsMod: typeof import('../reserved-slugs')
let sessionMod: typeof import('../session')
let onboardingMod: typeof import('../../onboarding/artist-onboarding')
let verifyApiMod: typeof import('../verify-api-request')

beforeAll(async () => {
  reservedSlugsMod = await import('../reserved-slugs')
  sessionMod = await import('../session')
  onboardingMod = await import('../../onboarding/artist-onboarding')
  verifyApiMod = await import('../verify-api-request')
})

describe('reserved-slugs and validation', () => {
  it('detects reserved slugs such as www, login, and studio', () => {
    expect(reservedSlugsMod.isReservedArtistSlug('www')).toBe(true)
    expect(reservedSlugsMod.isReservedArtistSlug('LOGIN')).toBe(true)
    expect(reservedSlugsMod.isReservedArtistSlug('studio')).toBe(true)
    for (const taken of ['crm', 'os', 'storefront', 'social', 'mockups', 'heritage']) {
      expect(reservedSlugsMod.isReservedArtistSlug(taken)).toBe(true)
    }
    expect(reservedSlugsMod.isReservedArtistSlug('clara-mendez')).toBe(false)
  })

  it('normalizes accents, spaces, and max length (40 chars)', () => {
    expect(reservedSlugsMod.normalizeArtistSlug('  María José Peña!  ')).toBe('maria-jose-pena')
    expect(reservedSlugsMod.normalizeArtistSlug('a'.repeat(55))).toHaveLength(40)
  })

  it('validateNewArtistSlug rejects reserved slugs, accents, and invalid lengths', () => {
    expect(reservedSlugsMod.validateNewArtistSlug('www').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('login').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('studio').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('maría').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('ab').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('a'.repeat(41)).ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('luna--vega').ok).toBe(false)
    expect(reservedSlugsMod.validateNewArtistSlug('Clara-Mendez')).toEqual({
      ok: true,
      slug: 'clara-mendez',
    })
  })
})

describe('buildInitialSiteConfig', () => {
  it('builds valid configs for minimal-gallery, editorial, and immersive templates', () => {
    const minimal = onboardingMod.buildInitialSiteConfig({
      displayName: 'Clara Méndez',
      template: 'minimal-gallery',
      whatsappNumber: '+5491122334455',
    })
    expect(() => SiteConfigSchema.parse(minimal)).not.toThrow()
    expect(minimal.styleTokens).toMatchObject({
      background: '#ffffff',
      text: '#1a1a1a',
      accent: '#b86b35',
    })
    expect(minimal.identity.siteTitle).toBe('Clara Méndez')
    expect(minimal.header?.whatsappNumber).toBe('+5491122334455')
    expect(minimal.footer?.whatsapp).toBe('+5491122334455')

    const editorial = onboardingMod.buildInitialSiteConfig({
      displayName: 'Mateo Solís',
      template: 'editorial',
    })
    expect(() => SiteConfigSchema.parse(editorial)).not.toThrow()
    expect(editorial.styleTokens).toMatchObject({
      background: '#faf7f2',
      text: '#1c1917',
      accent: '#9a3412',
      fontPair: 'playfair-raleway',
    })

    const immersive = onboardingMod.buildInitialSiteConfig({
      displayName: 'Nora Luz',
      template: 'immersive',
    })
    expect(() => SiteConfigSchema.parse(immersive)).not.toThrow()
    expect(immersive.styleTokens).toMatchObject({
      background: '#111111',
      text: '#f5f3ef',
      accent: '#d4a373',
      fontPair: 'cormorant-jost',
    })
  })
})

describe('file mode auth + onboarding + verifyEditorRequest flow', () => {
  let tempDir: string

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'quadro-auth-test-'))
  })

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('completes signUp -> signIn -> session -> onboarding -> verifyEditorRequest', async () => {
    const signUpRes = await sessionMod.signUpWithEmail(
      { email: 'clara@ejemplo.com', password: 'password123' },
      tempDir
    )
    expect(signUpRes.ok).toBe(true)
    if (!signUpRes.ok) return
    expect(signUpRes.needsEmailConfirmation).toBe(false)
    expect(signUpRes.tokens?.accessToken).toBeTruthy()

    const dupRes = await sessionMod.signUpWithEmail(
      { email: 'CLARA@ejemplo.com', password: 'password123' },
      tempDir
    )
    expect(dupRes.ok).toBe(false)

    const badSignIn = await sessionMod.signInWithEmail(
      { email: 'clara@ejemplo.com', password: 'wrong-password' },
      tempDir
    )
    expect(badSignIn.ok).toBe(false)

    const signInRes = await sessionMod.signInWithEmail(
      { email: 'clara@ejemplo.com', password: 'password123' },
      tempDir
    )
    expect(signInRes.ok).toBe(true)
    if (!signInRes.ok) return

    const cookieHeader = `${sessionMod.ACCESS_COOKIE}=${encodeURIComponent(
      signInRes.tokens.accessToken
    )}`

    const sessionUser = await sessionMod.getSessionUserFromRequest(
      new Request('http://localhost/api/auth/me', { headers: { cookie: cookieHeader } }),
      tempDir
    )
    expect(sessionUser).toEqual({ id: signInRes.user.id, email: 'clara@ejemplo.com' })

    const cookieStoreUser = await sessionMod.getSessionUserFromCookies(
      {
        get: (name) =>
          name === sessionMod.ACCESS_COOKIE ? { value: signInRes.tokens.accessToken } : undefined,
      },
      tempDir
    )
    expect(cookieStoreUser).toEqual({ id: signInRes.user.id, email: 'clara@ejemplo.com' })

    const availBefore = await onboardingMod.isSlugAvailable('clara-mendez', tempDir)
    expect(availBefore).toEqual({ available: true, normalizedSlug: 'clara-mendez' })

    const created = await onboardingMod.createArtistSiteForUser(
      {
        userId: signInRes.user.id,
        email: signInRes.user.email,
        displayName: 'Clara Méndez',
        slug: 'clara-mendez',
        template: 'editorial',
        whatsappNumber: '+5491112345678',
      },
      tempDir
    )
    expect(created.ok).toBe(true)

    const publishedRaw = await readFile(
      path.join(tempDir, 'clara-mendez', 'config.published.json'),
      'utf-8'
    )
    expect(JSON.parse(publishedRaw).identity.siteTitle).toBe('Clara Méndez')

    const artist = await onboardingMod.getArtistByUserId(signInRes.user.id, tempDir)
    expect(artist).toEqual({ slug: 'clara-mendez', displayName: 'Clara Méndez' })

    const availAfter = await onboardingMod.isSlugAvailable('clara-mendez', tempDir)
    expect(availAfter.available).toBe(false)

    // Multi-sitio: same user can create a second site; global duplicate slug still fails with 409
    const secondSite = await onboardingMod.createArtistSiteForUser(
      {
        userId: signInRes.user.id,
        email: signInRes.user.email,
        displayName: 'Clara Dos',
        slug: 'clara-dos',
        template: 'minimal-gallery',
      },
      tempDir
    )
    expect(secondSite.ok).toBe(true)

    const dupSlugSite = await onboardingMod.createArtistSiteForUser(
      {
        userId: signInRes.user.id,
        email: signInRes.user.email,
        displayName: 'Clara Dup',
        slug: 'clara-mendez',
        template: 'minimal-gallery',
      },
      tempDir
    )
    expect(dupSlugSite).toMatchObject({ ok: false, status: 409 })

    const allSites = await onboardingMod.getArtistsByUserId(signInRes.user.id, tempDir)
    expect(allSites.map((s) => s.slug)).toEqual(['clara-dos', 'clara-mendez'])

    const ownedSecond = await onboardingMod.getArtistBySlugAndUserId(
      'clara-dos',
      signInRes.user.id,
      tempDir
    )
    expect(ownedSecond?.slug).toBe('clara-dos')

    const isolatedUser = await onboardingMod.getArtistsByUserId('other-user-id', tempDir)
    expect(isolatedUser).toEqual([])
    expect(
      await onboardingMod.getArtistBySlugAndUserId('clara-dos', 'other-user-id', tempDir)
    ).toBeNull()

    // verifyEditorRequest with sentinel header + valid cookie for both owned sites
    const okReq = new Request('http://localhost/api/draft', {
      method: 'POST',
      headers: {
        'x-editor-token': sessionMod.SESSION_SENTINEL_TOKEN,
        cookie: cookieHeader,
      },
    })
    const okVerify = await verifyApiMod.verifyEditorRequest(okReq, 'clara-mendez', undefined, tempDir)
    expect(okVerify).toEqual({ ok: true, artistSlug: 'clara-mendez' })

    const okVerifySecond = await verifyApiMod.verifyEditorRequest(
      okReq,
      'clara-dos',
      undefined,
      tempDir
    )
    expect(okVerifySecond).toEqual({ ok: true, artistSlug: 'clara-dos' })

    // 403 for another artist slug
    const wrongSlugVerify = await verifyApiMod.verifyEditorRequest(
      okReq,
      'otro-artista',
      undefined,
      tempDir
    )
    expect(wrongSlugVerify).toMatchObject({ ok: false, status: 403 })

    // Delete site: 400 on mismatch, 404 for foreign owner, 200 on exact match
    const badConfirm = await onboardingMod.deleteArtistSiteForUser(
      { slug: 'clara-dos', userId: signInRes.user.id, confirmSlug: 'clara-mendez' },
      tempDir
    )
    expect(badConfirm).toMatchObject({ ok: false, status: 400 })

    const foreignDelete = await onboardingMod.deleteArtistSiteForUser(
      { slug: 'clara-dos', userId: 'other-user-id', confirmSlug: 'clara-dos' },
      tempDir
    )
    expect(foreignDelete).toMatchObject({ ok: false, status: 404 })

    const okDelete = await onboardingMod.deleteArtistSiteForUser(
      { slug: 'clara-dos', userId: signInRes.user.id, confirmSlug: ' clara-dos ' },
      tempDir
    )
    expect(okDelete).toEqual({ ok: true })
    const remainingSites = await onboardingMod.getArtistsByUserId(signInRes.user.id, tempDir)
    expect(remainingSites.map((s) => s.slug)).toEqual(['clara-mendez'])

    // 401 when __session__ sent without cookie
    const noCookieReq = new Request('http://localhost/api/draft', {
      method: 'POST',
      headers: { 'x-editor-token': sessionMod.SESSION_SENTINEL_TOKEN },
    })
    const noCookieVerify = await verifyApiMod.verifyEditorRequest(
      noCookieReq,
      'clara-mendez',
      undefined,
      tempDir
    )
    expect(noCookieVerify).toMatchObject({ ok: false, status: 401 })
  })
})
