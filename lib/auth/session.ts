import { createHmac, randomUUID, timingSafeEqual } from 'crypto'
import { hashPassword, verifyPassword } from './password'
import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import { getStorageBackend } from '../db/backend'
import { authenticateAccount, getSessionVersion, registerAccount } from './accounts'

export const SESSION_SENTINEL_TOKEN = '__session__'
export const ACCESS_COOKIE = 'qs_access_token'
export const REFRESH_COOKIE = 'qs_refresh_token'
export const ACCESS_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7
export const REFRESH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30

export type SessionUser = {
  id: string
  email: string
}

export type SessionTokens = {
  accessToken: string
  refreshToken?: string
}

export type LocalArtistEntry = {
  slug: string
  displayName: string | null
  updatedAt: string
}

export type LocalAuthUserRecord = {
  id: string
  email: string
  passwordHash: string
  artistSlug?: string
  displayName?: string
  artistSlugs?: LocalArtistEntry[]
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LOCAL_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7

function getLocalSessionSecret(): string {
  const configured = process.env.SESSION_SECRET || process.env.AUTH_SECRET
  if (configured) return configured
  if (getStorageBackend() === 'postgres') {
    throw new Error('Missing required environment variable: SESSION_SECRET')
  }
  return 'quadro-local-dev-session-secret'
}

export function getLocalAuthUsersPath(baseDir?: string): string {
  return baseDir
    ? path.join(baseDir, 'auth-users.local.json')
    : path.join(process.cwd(), 'data', 'auth-users.local.json')
}

/** Reads the local JSON user store (returns [] when missing). */
export async function readLocalAuthUsers(baseDir?: string): Promise<LocalAuthUserRecord[]> {
  try {
    const raw = await readFile(getLocalAuthUsersPath(baseDir), 'utf-8')
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is LocalAuthUserRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as LocalAuthUserRecord).id === 'string' &&
        typeof (item as LocalAuthUserRecord).email === 'string' &&
        typeof (item as LocalAuthUserRecord).passwordHash === 'string'
    )
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw err
  }
}

/** Persists the local JSON user store. */
export async function writeLocalAuthUsers(
  users: LocalAuthUserRecord[],
  baseDir?: string
): Promise<void> {
  const filePath = getLocalAuthUsersPath(baseDir)
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, `${JSON.stringify(users, null, 2)}\n`, 'utf-8')
}

/** Signs a session token; `sessionVersion` (Postgres accounts) lets a password reset end old sessions. */
function signLocalAccessToken(user: SessionUser, sessionVersion?: number): string {
  const payload = {
    sub: user.id,
    email: user.email,
    exp: Math.floor(Date.now() / 1000) + LOCAL_TOKEN_TTL_SECONDS,
    ...(sessionVersion !== undefined ? { sv: sessionVersion } : {}),
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', getLocalSessionSecret())
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${sig}`
}

function verifyLocalAccessToken(token: string): (SessionUser & { sessionVersion?: number }) | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expectedSig = createHmac('sha256', getLocalSessionSecret())
    .update(encoded)
    .digest('base64url')

  const sigBuf = Buffer.from(sig, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed !== 'object') return null
    const { sub, email, exp, sv } = parsed as { sub?: unknown; email?: unknown; exp?: unknown; sv?: unknown }
    if (typeof sub !== 'string' || typeof email !== 'string' || typeof exp !== 'number') {
      return null
    }
    if (exp <= Math.floor(Date.now() / 1000)) {
      return null
    }
    return typeof sv === 'number' ? { id: sub, email, sessionVersion: sv } : { id: sub, email }
  } catch {
    return null
  }
}

/** Parses an HTTP `Cookie` header into a key-value map. */
export function parseCookieHeader(header: string | null): Record<string, string> {
  if (!header) return {}
  const result: Record<string, string> = {}
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=')
    if (eqIdx <= 0) continue
    const key = part.slice(0, eqIdx).trim()
    const rawVal = part.slice(eqIdx + 1).trim()
    if (!key) continue
    try {
      result[key] = decodeURIComponent(rawVal)
    } catch {
      result[key] = rawVal
    }
  }
  return result
}

/** Returns standard cookie attributes for auth session cookies. */
export function buildSessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeSeconds,
  }
}

function isCloudAuth(baseDir?: string): boolean {
  return !baseDir && getStorageBackend() === 'postgres'
}

/**
 * Registers an artist account with email and password. With Postgres the account must
 * confirm its email first, so no session is returned; file mode signs in at once.
 */
export async function signUpWithEmail(
  params: { email: string; password: string },
  baseDir?: string
): Promise<
  | {
      ok: true
      user: SessionUser
      tokens: SessionTokens | null
      needsEmailConfirmation: boolean
    }
  | { ok: false; error: string }
> {
  const email = params.email.trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: 'Ingresa un email válido.' }
  }
  if (!params.password || params.password.length < 6) {
    return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' }
  }

  if (isCloudAuth(baseDir)) {
    const result = await registerAccount(email, params.password)
    if (!result.ok) return result
    return {
      ok: true,
      user: { id: result.user.id, email: result.user.email },
      tokens: null,
      needsEmailConfirmation: true,
    }
  }

  const users = await readLocalAuthUsers(baseDir)
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, error: 'Ya existe una cuenta con ese email.' }
  }

  const newUser: LocalAuthUserRecord = {
    id: randomUUID(),
    email,
    passwordHash: hashPassword(params.password),
  }
  users.push(newUser)
  await writeLocalAuthUsers(users, baseDir)

  const sessionUser: SessionUser = { id: newUser.id, email: newUser.email }
  return {
    ok: true,
    user: sessionUser,
    tokens: { accessToken: signLocalAccessToken(sessionUser) },
    needsEmailConfirmation: false,
  }
}

/** Signs in an artist account with email and password. */
export async function signInWithEmail(
  params: { email: string; password: string },
  baseDir?: string
): Promise<{ ok: true; user: SessionUser; tokens: SessionTokens } | { ok: false; error: string }> {
  const email = params.email.trim().toLowerCase()
  if (!EMAIL_RE.test(email) || !params.password) {
    return { ok: false, error: 'Email o contraseña incorrectos.' }
  }

  if (isCloudAuth(baseDir)) {
    const result = await authenticateAccount(email, params.password)
    if (!result.ok) return result
    const user: SessionUser = { id: result.user.id, email: result.user.email }
    return {
      ok: true,
      user,
      tokens: { accessToken: signLocalAccessToken(user, result.user.sessionVersion) },
    }
  }

  const users = await readLocalAuthUsers(baseDir)
  const found = users.find((u) => u.email.toLowerCase() === email)
  if (!found || !verifyPassword(params.password, found.passwordHash)) {
    return { ok: false, error: 'Email o contraseña incorrectos.' }
  }

  const sessionUser: SessionUser = { id: found.id, email: found.email }
  return {
    ok: true,
    user: sessionUser,
    tokens: { accessToken: signLocalAccessToken(sessionUser) },
  }
}

/** Signs a session for a Postgres account, bound to its current session version. */
export function createAccountSessionTokens(user: SessionUser, sessionVersion: number): SessionTokens {
  return { accessToken: signLocalAccessToken(user, sessionVersion) }
}

/** Resolves a session user from session cookies; Postgres sessions must match the account's session version. */
export async function getSessionUserFromTokens(
  tokens: { accessToken?: string; refreshToken?: string },
  optionsOrBaseDir?: { allowRefresh?: boolean; baseDir?: string } | string
): Promise<{ user: SessionUser; refreshedTokens?: SessionTokens } | null> {
  const baseDir = typeof optionsOrBaseDir === 'string' ? optionsOrBaseDir : optionsOrBaseDir?.baseDir
  const allowRefresh =
    typeof optionsOrBaseDir === 'string' ? true : (optionsOrBaseDir?.allowRefresh ?? true)

  if (!tokens.accessToken && !tokens.refreshToken) {
    return null
  }

  if (!tokens.accessToken) return null
  const verified = verifyLocalAccessToken(tokens.accessToken)
  if (!verified) return null
  const user: SessionUser = { id: verified.id, email: verified.email }

  if (isCloudAuth(baseDir)) {
    const current = await getSessionVersion(verified.id)
    if (current === null || current !== verified.sessionVersion) return null
  }
  return { user }
}

/** Reads and validates the authenticated user from a Request's `Cookie` header. */
export async function getSessionUserFromRequest(
  request: Request,
  baseDir?: string
): Promise<SessionUser | null> {
  const parsedCookies = parseCookieHeader(request.headers.get('cookie'))
  const result = await getSessionUserFromTokens(
    {
      accessToken: parsedCookies[ACCESS_COOKIE],
      refreshToken: parsedCookies[REFRESH_COOKIE],
    },
    { allowRefresh: true, baseDir }
  )

  if (result?.refreshedTokens) {
    try {
      const { cookies } = await import('next/headers')
      const store = await cookies()
      store.set(
        ACCESS_COOKIE,
        result.refreshedTokens.accessToken,
        buildSessionCookieOptions(ACCESS_COOKIE_MAX_AGE_SECONDS)
      )
      if (result.refreshedTokens.refreshToken) {
        store.set(
          REFRESH_COOKIE,
          result.refreshedTokens.refreshToken,
          buildSessionCookieOptions(REFRESH_COOKIE_MAX_AGE_SECONDS)
        )
      }
    } catch {
      /* fuera de contexto request de Next.js en tests unitarios */
    }
  }

  return result?.user ?? null
}

/** Reads and validates the authenticated user from a Next.js `cookies()` store without rotating refresh tokens. */
export async function getSessionUserFromCookies(
  cookieStore: { get(name: string): { value: string } | undefined },
  baseDir?: string
): Promise<SessionUser | null> {
  const result = await getSessionUserFromTokens(
    {
      accessToken: cookieStore.get(ACCESS_COOKIE)?.value,
      refreshToken: cookieStore.get(REFRESH_COOKIE)?.value,
    },
    { allowRefresh: false, baseDir }
  )
  return result?.user ?? null
}

/** Returns true when a non-empty refresh token cookie is present in the cookie store. */
export function hasRefreshCookie(cookieStore: {
  get(name: string): { value: string } | undefined
}): boolean {
  return Boolean(cookieStore.get(REFRESH_COOKIE)?.value)
}
