import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSessionUserFromCookies } from '@/lib/auth/session'
import { getArtistsByUserId } from '@/lib/onboarding/artist-onboarding'
import { SsoHandoffClient } from './SsoHandoffClient'

export const dynamic = 'force-dynamic'

const SLUG_PATTERN = /^[a-z0-9-]+$/

function pickQueryParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0]
  return undefined
}

function sanitizeSsoNextPath(rawNext: string | undefined): string {
  const trimmed = rawNext?.trim()
  if (!trimmed) return '/studio'
  if (trimmed === '/studio' || trimmed === '/onboarding') {
    return trimmed
  }
  if (trimmed.startsWith('/studio/')) {
    const slug = trimmed.slice('/studio/'.length)
    if (SLUG_PATTERN.test(slug)) {
      return `/studio/${slug}`
    }
  }
  return '/studio'
}

/** Server page for Quadro SSO handoff, redirecting already-authenticated users. */
export default async function SsoPage(
  props: {
    searchParams?: Promise<{ next?: string | string[] }>
  }
) {
  const searchParams = await props.searchParams;
  const safeNext = sanitizeSsoNextPath(pickQueryParam(searchParams?.next))
  const user = await getSessionUserFromCookies(await cookies())

  if (user) {
    const artists = await getArtistsByUserId(user.id)
    redirect(artists.length > 0 ? safeNext : '/onboarding')
  }

  const qatalogUrl =
    process.env.QUADRO_QATALOG_URL?.trim() || 'https://quadro-nt.com/qatalog'
  const hubUrl = process.env.QUADRO_HUB_URL?.trim() || 'https://quadro-nt.com'

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4 py-12 text-[#161616]">
      <SsoHandoffClient
        nextPath={safeNext}
        qatalogUrl={qatalogUrl}
        hubUrl={hubUrl}
      />
    </main>
  )
}
