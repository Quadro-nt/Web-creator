import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'

/** Hashes a password with scrypt and a random salt, as `salt:hash` in hex. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

/** Checks a password against a `salt:hash` string from hashPassword. */
export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':')
  if (parts.length !== 2) return false
  const [salt, hashHex] = parts
  if (!salt || !hashHex) return false

  const expected = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(password, salt, 64)
  if (expected.length !== actual.length) return false
  return timingSafeEqual(actual, expected)
}
