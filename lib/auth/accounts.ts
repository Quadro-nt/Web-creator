import { createHash, randomBytes, randomUUID } from 'crypto'
import { getDb, type Db } from '@/lib/db/postgres'
import { sendMail } from '@/lib/mail/mailer'
import { hashPassword, verifyPassword } from './password'

export type AccountUser = { id: string; email: string; sessionVersion: number }

type TokenPurpose = 'verify_email' | 'reset_password'

const TOKEN_TTL_MS: Record<TokenPurpose, number> = {
  verify_email: 24 * 60 * 60 * 1000,
  reset_password: 60 * 60 * 1000,
}

/** A user gets at most one email of each kind per minute. */
const EMAIL_THROTTLE_MS = 60 * 1000

type UserRow = {
  id: string
  email: string
  password_hash: string | null
  email_verified_at: Date | null
  session_version: number
}

function toAccountUser(row: UserRow): AccountUser {
  return { id: row.id, email: row.email, sessionVersion: Number(row.session_version) }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Public URL of the app (e.g. https://sites.quadro-nt.com), used in email links and redirects. */
export function getAppBaseUrl(): string {
  const raw = process.env.APP_BASE_URL?.trim().replace(/\/+$/, '')
  if (!raw) throw new Error('Missing required environment variable: APP_BASE_URL')
  return raw
}

async function findUserByEmail(db: Db, email: string): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>(
    'SELECT id, email, password_hash, email_verified_at, session_version FROM users WHERE email = $1',
    [email]
  )
  return rows[0] ?? null
}

/** Creates a single-use token unless one of the same kind was issued within the throttle window. */
async function issueToken(db: Db, userId: string, purpose: TokenPurpose): Promise<string | null> {
  const { rows } = await db.query<{ created_at: Date }>(
    `SELECT created_at FROM auth_tokens WHERE user_id = $1 AND purpose = $2
     ORDER BY created_at DESC LIMIT 1`,
    [userId, purpose]
  )
  if (rows[0] && Date.now() - new Date(rows[0].created_at).getTime() < EMAIL_THROTTLE_MS) {
    return null
  }
  const token = randomBytes(32).toString('base64url')
  await db.query(
    'INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, $4)',
    [hashToken(token), userId, purpose, new Date(Date.now() + TOKEN_TTL_MS[purpose])]
  )
  return token
}

/**
 * Issues a token and emails it. If sending fails the token is deleted, so the throttle
 * does not block a retry, and the error goes up to the route.
 */
async function issueAndSend(
  db: Db,
  user: { id: string; email: string },
  purpose: TokenPurpose,
  send: (email: string, token: string) => Promise<void>
): Promise<void> {
  const token = await issueToken(db, user.id, purpose)
  if (!token) return
  try {
    await send(user.email, token)
  } catch (err) {
    await db.query('DELETE FROM auth_tokens WHERE token_hash = $1', [hashToken(token)])
    throw err
  }
}

/** Marks a valid, unused, unexpired token as used and returns its user, atomically. */
async function consumeToken(db: Db, token: string, purpose: TokenPurpose): Promise<string | null> {
  if (!token) return null
  const { rows } = await db.query<{ user_id: string }>(
    `UPDATE auth_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token), purpose]
  )
  return rows[0]?.user_id ?? null
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function buildEmail(params: { intro: string; action: string; url: string; outro: string }) {
  const text = `${params.intro}\n\n${params.action}: ${params.url}\n\n${params.outro}\n\nQuadro Sites`
  const html = `<p>${escapeHtml(params.intro)}</p>
<p><a href="${escapeHtml(params.url)}">${escapeHtml(params.action)}</a></p>
<p style="color:#666;font-size:13px">${escapeHtml(params.outro)}</p>
<p>Quadro Sites</p>`
  return { text, html }
}

async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const url = `${getAppBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}`
  await sendMail({
    to: email,
    subject: 'Confirma tu correo en Quadro Sites',
    ...buildEmail({
      intro: 'Gracias por crear tu cuenta en Quadro Sites. Confirma tu correo para empezar a crear tu sitio.',
      action: 'Confirmar mi correo',
      url,
      outro: 'El enlace vence en 24 horas. Si no creaste esta cuenta, ignora este mensaje.',
    }),
  })
}

async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  // The token travels in the fragment, which browsers never send to the server, so it stays out of access logs.
  const url = `${getAppBaseUrl()}/recuperar/nueva#token=${encodeURIComponent(token)}`
  await sendMail({
    to: email,
    subject: 'Restablece tu contraseña de Quadro Sites',
    ...buildEmail({
      intro: 'Recibimos un pedido para restablecer la contraseña de tu cuenta de Quadro Sites.',
      action: 'Elegir una nueva contraseña',
      url,
      outro: 'El enlace vence en 1 hora y sirve una sola vez. Si no lo pediste, ignora este mensaje: tu contraseña no cambia.',
    }),
  })
}

/**
 * Registers an email and password and sends the confirmation email. An unverified
 * account with the same email is taken over (its password replaced), so nobody can
 * block an address by registering it first; a verified one is refused.
 */
export async function registerAccount(
  email: string,
  password: string
): Promise<{ ok: true; user: AccountUser } | { ok: false; error: string }> {
  const db = getDb()
  const existing = await findUserByEmail(db, email)
  if (existing?.email_verified_at) {
    return { ok: false, error: 'Ya existe una cuenta con ese email.' }
  }

  let user: UserRow
  if (existing) {
    const { rows } = await db.query<UserRow>(
      `UPDATE users SET password_hash = $2, session_version = session_version + 1, updated_at = now()
       WHERE id = $1 RETURNING id, email, password_hash, email_verified_at, session_version`,
      [existing.id, hashPassword(password)]
    )
    user = rows[0]
    await db.query("DELETE FROM auth_tokens WHERE user_id = $1 AND purpose = 'verify_email'", [user.id])
  } else {
    const { rows } = await db.query<UserRow>(
      `INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)
       RETURNING id, email, password_hash, email_verified_at, session_version`,
      [randomUUID(), email, hashPassword(password)]
    )
    user = rows[0]
  }

  await issueAndSend(db, user, 'verify_email', sendVerificationEmail)
  return { ok: true, user: toAccountUser(user) }
}

/**
 * Checks email and password. An unverified account gets its confirmation email again
 * (throttled) and is refused until confirmed; that is only revealed after the right password.
 */
export async function authenticateAccount(
  email: string,
  password: string
): Promise<{ ok: true; user: AccountUser } | { ok: false; error: string }> {
  const db = getDb()
  const user = await findUserByEmail(db, email)
  if (!user?.password_hash || !verifyPassword(password, user.password_hash)) {
    return { ok: false, error: 'Email o contraseña incorrectos.' }
  }
  if (!user.email_verified_at) {
    await issueAndSend(db, user, 'verify_email', sendVerificationEmail)
    return {
      ok: false,
      error: 'Confirma tu correo para ingresar. Te enviamos el enlace de nuevo; revisa tu bandeja de entrada.',
    }
  }
  return { ok: true, user: toAccountUser(user) }
}

/** Confirms an email from the link in the confirmation email. */
export async function verifyEmailToken(token: string): Promise<boolean> {
  const db = getDb()
  const userId = await consumeToken(db, token, 'verify_email')
  if (!userId) return false
  await db.query(
    'UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1',
    [userId]
  )
  return true
}

/** Emails a password-reset link if the account exists. Says nothing about whether it does. */
export async function requestPasswordReset(email: string): Promise<void> {
  const db = getDb()
  const user = await findUserByEmail(db, email)
  if (!user) return
  await issueAndSend(db, user, 'reset_password', sendPasswordResetEmail)
}

/**
 * Sets a new password from a reset link. It also confirms the email (the link proves
 * the mailbox) and ends every existing session.
 */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const db = getDb()
  const userId = await consumeToken(db, token, 'reset_password')
  if (!userId) return false
  await db.query(
    `UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()),
       session_version = session_version + 1, updated_at = now()
     WHERE id = $1`,
    [userId, hashPassword(password)]
  )
  return true
}

/**
 * Finds or creates the account for an email the Quadro Hub has verified. If an
 * unverified account already holds that email, whoever registered it never proved the
 * mailbox, so its password and sessions are dropped before the Hub user takes it.
 */
export async function upsertVerifiedAccount(email: string): Promise<AccountUser> {
  const db = getDb()
  const existing = await findUserByEmail(db, email)
  if (existing?.email_verified_at) return toAccountUser(existing)

  if (existing) {
    const { rows } = await db.query<UserRow>(
      `UPDATE users SET email_verified_at = now(), password_hash = NULL,
         session_version = session_version + 1, updated_at = now()
       WHERE id = $1 RETURNING id, email, password_hash, email_verified_at, session_version`,
      [existing.id]
    )
    return toAccountUser(rows[0])
  }

  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (id, email, email_verified_at) VALUES ($1, $2, now())
     RETURNING id, email, password_hash, email_verified_at, session_version`,
    [randomUUID(), email]
  )
  return toAccountUser(rows[0])
}

/** Current session version of a user, or null if the user no longer exists. */
export async function getSessionVersion(userId: string): Promise<number | null> {
  const { rows } = await getDb().query<{ session_version: number }>(
    'SELECT session_version FROM users WHERE id = $1',
    [userId]
  )
  return rows[0] ? Number(rows[0].session_version) : null
}
