import { NextResponse } from 'next/server'
import { getAppBaseUrl, verifyEmailToken } from '@/lib/auth/accounts'
import { getStorageBackend } from '@/lib/db/backend'

/** Confirms an account email from the link in the confirmation email, then sends the user to log in. */
export async function GET(request: Request) {
  if (getStorageBackend() !== 'postgres') {
    return NextResponse.json({ error: 'No disponible.' }, { status: 404 })
  }
  const token = new URL(request.url).searchParams.get('token') ?? ''
  const verified = await verifyEmailToken(token)
  const target = verified ? '/login?notice=verified' : '/login?error=verify_failed'
  return NextResponse.redirect(new URL(target, getAppBaseUrl()), 303)
}
