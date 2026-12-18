/** @jest-environment node */
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals'
import { closeTestDb, createMigratedTestDb } from '@/lib/db/test-db'
import { setDbForTests } from '@/lib/db/postgres'
import { setMailSenderForTests, type MailMessage } from '@/lib/mail/mailer'
import { POST as signupPost } from '@/app/api/auth/signup/route'
import { POST as loginPost } from '@/app/api/auth/login/route'
import { GET as verifyGet } from '@/app/api/auth/verify-email/route'
import { POST as resetRequestPost } from '@/app/api/auth/password-reset/request/route'
import { POST as resetConfirmPost } from '@/app/api/auth/password-reset/confirm/route'

const saved = { ...process.env }
let outbox: MailMessage[]

function postJson(url: string, body: unknown): Request {
  return new Request(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function tokenFrom(message: MailMessage, pattern: RegExp): string {
  return decodeURIComponent(pattern.exec(message.text)?.[1] ?? '')
}

beforeEach(async () => {
  process.env.STORAGE_BACKEND = 'postgres'
  process.env.SESSION_SECRET = 'test-session-secret'
  process.env.APP_BASE_URL = 'https://sites.example.test'
  setDbForTests(await createMigratedTestDb())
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

describe('account email routes (postgres)', () => {
  it('signs up without a session, confirms the email by link, then logs in', async () => {
    const signup = await signupPost(postJson('/api/auth/signup', { email: 'ana@example.com', password: 'clave-segura-1' }))
    expect(signup.status).toBe(200)
    expect(await signup.json()).toMatchObject({ ok: true, needsEmailConfirmation: true })
    expect(signup.headers.get('set-cookie')).toBeNull()

    const token = tokenFrom(outbox[0], /verify-email\?token=(\S+)/)
    const verified = await verifyGet(new Request(`http://localhost:3000/api/auth/verify-email?token=${encodeURIComponent(token)}`))
    expect(verified.status).toBe(303)
    expect(verified.headers.get('location')).toBe('https://sites.example.test/login?notice=verified')

    const reused = await verifyGet(new Request(`http://localhost:3000/api/auth/verify-email?token=${encodeURIComponent(token)}`))
    expect(reused.headers.get('location')).toBe('https://sites.example.test/login?error=verify_failed')

    const login = await loginPost(postJson('/api/auth/login', { email: 'ana@example.com', password: 'clave-segura-1' }))
    expect(login.status).toBe(200)
    expect(login.headers.get('set-cookie')).toContain('qs_access_token=')
  })

  it('answers the same for known and unknown emails and resets the password from the link', async () => {
    await signupPost(postJson('/api/auth/signup', { email: 'ana@example.com', password: 'clave-segura-1' }))

    const unknown = await resetRequestPost(postJson('/api/auth/password-reset/request', { email: 'nadie@example.com' }))
    const known = await resetRequestPost(postJson('/api/auth/password-reset/request', { email: 'Ana@Example.com' }))
    expect(await unknown.json()).toEqual({ ok: true })
    expect(await known.json()).toEqual({ ok: true })
    expect(outbox.map((m) => m.to)).toEqual(['ana@example.com', 'ana@example.com'])

    const token = tokenFrom(outbox[1], /recuperar\/nueva#token=(\S+)/)
    const tooShort = await resetConfirmPost(postJson('/api/auth/password-reset/confirm', { token, password: 'corta' }))
    expect(tooShort.status).toBe(400)

    const confirm = await resetConfirmPost(postJson('/api/auth/password-reset/confirm', { token, password: 'nueva-clave-99' }))
    expect(await confirm.json()).toEqual({ ok: true })
    const again = await resetConfirmPost(postJson('/api/auth/password-reset/confirm', { token, password: 'nueva-clave-99' }))
    expect(again.status).toBe(400)

    const login = await loginPost(postJson('/api/auth/login', { email: 'ana@example.com', password: 'nueva-clave-99' }))
    expect(login.status).toBe(200)
  })

  it('answers 503 when the email cannot be sent, and a retry sends it', async () => {
    setMailSenderForTests(async () => {
      throw new Error('relay down')
    })
    const failed = await signupPost(postJson('/api/auth/signup', { email: 'ana@example.com', password: 'clave-segura-1' }))
    expect(failed.status).toBe(503)
    expect(await failed.json()).toEqual({
      error: 'No pudimos enviar el correo en este momento. Inténtalo de nuevo en unos minutos.',
    })

    setMailSenderForTests(async (message) => {
      outbox.push(message)
    })
    const retried = await signupPost(postJson('/api/auth/signup', { email: 'ana@example.com', password: 'clave-segura-1' }))
    expect(retried.status).toBe(200)
    expect(outbox).toHaveLength(1)
  })

  it('rejects an invalid email in the reset request', async () => {
    const res = await resetRequestPost(postJson('/api/auth/password-reset/request', { email: 'no-es-email' }))
    expect(res.status).toBe(400)
  })

  it('is not available in file mode', async () => {
    process.env.STORAGE_BACKEND = 'file'
    expect((await verifyGet(new Request('http://localhost:3000/api/auth/verify-email?token=x'))).status).toBe(404)
    expect((await resetRequestPost(postJson('/api/auth/password-reset/request', { email: 'a@b.co' }))).status).toBe(404)
  })
})
