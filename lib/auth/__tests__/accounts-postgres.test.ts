/** @jest-environment node */
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals'
import { createHmac } from 'crypto'
import { closeTestDb, createMigratedTestDb } from '@/lib/db/test-db'
import { setDbForTests, type PoolLike } from '@/lib/db/postgres'
import { setMailSenderForTests, type MailMessage } from '@/lib/mail/mailer'
import { requestPasswordReset, resetPassword, verifyEmailToken } from '../accounts'
import {
  getSessionUserFromTokens,
  signInWithEmail,
  signUpWithEmail,
} from '../session'
import { exchangeQuadroSsoToken, verifyQuadroHandoffJwt } from '../sso'

const SSO_SECRET = 'test-sso-secret-0123456789abcdef'
const HUB = 'https://quadro-nt.com'

const saved = { ...process.env }
let db: PoolLike
let outbox: MailMessage[]

beforeEach(async () => {
  process.env.STORAGE_BACKEND = 'postgres'
  process.env.SESSION_SECRET = 'test-session-secret'
  process.env.APP_BASE_URL = 'https://sites.example.test'
  process.env.QUADRO_COMMERCIAL_SSO_SECRET = SSO_SECRET
  delete process.env.QUADRO_HUB_URL
  delete process.env.QUADRO_SSO_AUDIENCE
  db = await createMigratedTestDb()
  setDbForTests(db)
  outbox = []
  setMailSenderForTests(async (message) => {
    outbox.push(message)
  })
})

afterAll(async () => {
  setDbForTests(null)
  setMailSenderForTests(null)
  await closeTestDb()
  process.env = saved
})

function linkToken(message: MailMessage, pattern: RegExp): string {
  const match = pattern.exec(message.text)
  if (!match) throw new Error(`No link in: ${message.text}`)
  return decodeURIComponent(match[1])
}

const verifyToken = (m: MailMessage) => linkToken(m, /verify-email\?token=([^\s]+)/)
const resetToken = (m: MailMessage) => linkToken(m, /recuperar\/nueva#token=([^\s]+)/)

/** Lets the next email of the same kind through the one-per-minute throttle. */
async function expireThrottle() {
  await db.query("UPDATE auth_tokens SET created_at = now() - interval '2 minutes'")
}

async function signUpAndVerify(email = 'ana@example.com', password = 'clave-segura-1') {
  await signUpWithEmail({ email, password })
  expect(await verifyEmailToken(verifyToken(outbox[outbox.length - 1]))).toBe(true)
}

describe('sign-up and email confirmation', () => {
  it('asks to confirm the email, refuses login until then, and accepts it after', async () => {
    const signup = await signUpWithEmail({ email: 'Ana@Example.com', password: 'clave-segura-1' })
    expect(signup).toMatchObject({ ok: true, tokens: null, needsEmailConfirmation: true })
    expect(outbox).toHaveLength(1)
    expect(outbox[0].to).toBe('ana@example.com')
    expect(outbox[0].text).toContain('https://sites.example.test/api/auth/verify-email?token=')

    const early = await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    expect(early).toMatchObject({ ok: false })
    expect(outbox).toHaveLength(1) // throttled: the first email is under a minute old

    await expireThrottle()
    await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    expect(outbox).toHaveLength(2)

    expect(await verifyEmailToken(verifyToken(outbox[1]))).toBe(true)
    expect(await verifyEmailToken(verifyToken(outbox[1]))).toBe(false) // single use

    const login = await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    expect(login.ok).toBe(true)
    if (!login.ok) return
    const session = await getSessionUserFromTokens(login.tokens)
    expect(session?.user.email).toBe('ana@example.com')
  })

  it('does not reveal an unverified account to a wrong password', async () => {
    await signUpWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    await expireThrottle()
    const wrong = await signInWithEmail({ email: 'ana@example.com', password: 'otra-clave' })
    expect(wrong).toEqual({ ok: false, error: 'Email o contraseña incorrectos.' })
    expect(outbox).toHaveLength(1)
  })

  it('lets a new sign-up replace an unverified one but refuses a verified email', async () => {
    await signUpWithEmail({ email: 'ana@example.com', password: 'del-intruso-1' })
    const firstLink = verifyToken(outbox[0])
    await signUpWithEmail({ email: 'ana@example.com', password: 'de-ana-12345' })
    expect(await verifyEmailToken(firstLink)).toBe(false) // the earlier link no longer works
    expect(await verifyEmailToken(verifyToken(outbox[1]))).toBe(true)

    expect((await signInWithEmail({ email: 'ana@example.com', password: 'del-intruso-1' })).ok).toBe(false)
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'de-ana-12345' })).ok).toBe(true)
    expect(await signUpWithEmail({ email: 'ana@example.com', password: 'otra-12345' })).toEqual({
      ok: false,
      error: 'Ya existe una cuenta con ese email.',
    })
  })

  it('rejects expired confirmation links', async () => {
    await signUpWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    await db.query("UPDATE auth_tokens SET expires_at = now() - interval '1 second'")
    expect(await verifyEmailToken(verifyToken(outbox[0]))).toBe(false)
  })
})

describe('password reset', () => {
  it('sends nothing for an unknown email', async () => {
    await requestPasswordReset('nadie@example.com')
    expect(outbox).toEqual([])
  })

  it('sets the new password once and ends existing sessions', async () => {
    await signUpAndVerify()
    const before = await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    if (!before.ok) throw new Error('login failed')
    expect(await getSessionUserFromTokens(before.tokens)).not.toBeNull()

    await requestPasswordReset('ana@example.com')
    const mail = outbox[outbox.length - 1]
    expect(mail.subject).toContain('contraseña')
    const token = resetToken(mail)

    expect(await resetPassword(token, 'nueva-clave-99')).toBe(true)
    expect(await resetPassword(token, 'otra-vez-123')).toBe(false)

    expect(await getSessionUserFromTokens(before.tokens)).toBeNull()
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })).ok).toBe(false)
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'nueva-clave-99' })).ok).toBe(true)
  })

  it('also confirms the email of an unverified account', async () => {
    await signUpWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    await requestPasswordReset('ana@example.com')
    expect(await resetPassword(resetToken(outbox[1]), 'nueva-clave-99')).toBe(true)
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'nueva-clave-99' })).ok).toBe(true)
  })
})

describe('sessions', () => {
  it('rejects a token for a user that no longer exists', async () => {
    await signUpAndVerify()
    const login = await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })
    if (!login.ok) throw new Error('login failed')
    await db.query('DELETE FROM users')
    expect(await getSessionUserFromTokens(login.tokens)).toBeNull()
  })

  it('refuses to sign sessions without SESSION_SECRET', async () => {
    await signUpAndVerify()
    delete process.env.SESSION_SECRET
    delete process.env.AUTH_SECRET
    await expect(signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })).rejects.toThrow(
      'SESSION_SECRET'
    )
  })
})

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function mintHandoff(claims: Record<string, unknown>, options: { secret?: string; alg?: string } = {}) {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url({ alg: options.alg ?? 'HS256', typ: 'JWT' })
  const payload = b64url({
    iss: HUB,
    aud: 'sites',
    sub: 'quadro:42',
    email: 'ana@example.com',
    email_verified: true,
    iat: now,
    exp: now + 120,
    ...claims,
  })
  const sig = createHmac('sha256', options.secret ?? SSO_SECRET).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${sig}`
}

describe('Quadro Hub handoff token', () => {
  const opts = { secret: SSO_SECRET, issuer: HUB, audience: 'sites' }

  it('accepts a token minted like the shop does', () => {
    expect(verifyQuadroHandoffJwt(mintHandoff({ email: 'Ana@Example.com ' }), opts)).toEqual({
      sub: 'quadro:42',
      email: 'ana@example.com',
    })
  })

  it.each([
    ['another secret', mintHandoff({}, { secret: 'otro-secreto-0123456789' })],
    ['alg none', mintHandoff({}, { alg: 'none' })],
    ['the StoreFront audience', mintHandoff({ aud: 'storefront' })],
    ['another issuer', mintHandoff({ iss: 'https://evil.example' })],
    ['an unverified email', mintHandoff({ email_verified: false })],
    ['no email', mintHandoff({ email: '' })],
    ['no subject', mintHandoff({ sub: ' ' })],
    ['a lifetime over 600 s', mintHandoff({ exp: Math.floor(Date.now() / 1000) + 601 })],
    ['an expired token', mintHandoff({ iat: Math.floor(Date.now() / 1000) - 300, exp: Math.floor(Date.now() / 1000) - 31 })],
    ['a malformed token', 'abc.def'],
  ])('rejects %s', (_label, token) => {
    expect(verifyQuadroHandoffJwt(token, opts)).toBeNull()
  })

  it('accepts a token expired within the 30 s leeway', () => {
    const now = Math.floor(Date.now() / 1000)
    expect(verifyQuadroHandoffJwt(mintHandoff({ iat: now - 140, exp: now - 20 }), opts)).not.toBeNull()
  })

  it('creates a verified account on first use and reuses it after', async () => {
    const first = await exchangeQuadroSsoToken({ accessToken: mintHandoff({}) })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(await getSessionUserFromTokens(first.tokens)).toMatchObject({ user: { email: 'ana@example.com' } })

    const again = await exchangeQuadroSsoToken({ accessToken: mintHandoff({}) })
    expect(again.ok && again.user.id).toBe(first.user.id)
    expect((await db.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(1)
  })

  it('takes over an unverified account, dropping the password someone else set', async () => {
    await signUpWithEmail({ email: 'ana@example.com', password: 'del-intruso-1' })
    const sso = await exchangeQuadroSsoToken({ accessToken: mintHandoff({}) })
    expect(sso.ok).toBe(true)
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'del-intruso-1' })).ok).toBe(false)
  })

  it('keeps the password of a verified account', async () => {
    await signUpAndVerify()
    expect((await exchangeQuadroSsoToken({ accessToken: mintHandoff({}) })).ok).toBe(true)
    expect((await signInWithEmail({ email: 'ana@example.com', password: 'clave-segura-1' })).ok).toBe(true)
  })

  it('reports SSO as unavailable without the shared secret', async () => {
    delete process.env.QUADRO_COMMERCIAL_SSO_SECRET
    expect(await exchangeQuadroSsoToken({ accessToken: mintHandoff({}) })).toMatchObject({
      ok: false,
      status: 503,
      code: 'sso_not_configured',
    })
  })
})
