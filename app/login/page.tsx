import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthFormCard } from '@/components/auth/AuthFormCard'
import { getSessionUserFromCookies } from '@/lib/auth/session'
import { getArtistsByUserId } from '@/lib/onboarding/artist-onboarding'

export const dynamic = 'force-dynamic'

const SLUG_PATTERN = /^[a-z0-9-]+$/

function pickQueryParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0]
  return undefined
}

function sanitizeLoginNextPath(rawNext: string | undefined): string | undefined {
  const trimmed = rawNext?.trim()
  if (!trimmed) return undefined
  if (trimmed === '/studio' || trimmed === '/onboarding') {
    return trimmed
  }
  if (trimmed.startsWith('/studio/')) {
    const slug = trimmed.slice('/studio/'.length)
    if (SLUG_PATTERN.test(slug)) {
      return `/studio/${slug}`
    }
  }
  return undefined
}

/** Server page for artist login, redirecting authenticated users to studio or onboarding. */
export default async function LoginPage(
  props: {
    searchParams?: Promise<{
      error?: string | string[]
      notice?: string | string[]
      next?: string | string[]
    }>
  }
) {
  const searchParams = await props.searchParams;
  const safeNext = sanitizeLoginNextPath(pickQueryParam(searchParams?.next))

  const user = await getSessionUserFromCookies(await cookies())
  if (user) {
    const artists = await getArtistsByUserId(user.id)
    redirect(artists.length > 0 ? (safeNext ?? '/studio') : '/onboarding')
  }

  const initialError = pickQueryParam(searchParams?.error)
  const initialNotice = pickQueryParam(searchParams?.notice)

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-4 py-12 text-[#0E0706]">
      <AuthFormCard mode="login" initialError={initialError} initialNotice={initialNotice} />
    </main>
  )
}
