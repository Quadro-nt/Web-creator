import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthFormCard } from '@/components/auth/AuthFormCard'
import { getSessionUserFromCookies } from '@/lib/auth/session'
import { getArtistsByUserId } from '@/lib/onboarding/artist-onboarding'

export const dynamic = 'force-dynamic'

const VALID_TEMPLATES = ['minimal-gallery', 'editorial', 'immersive'] as const

function pickQueryParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value[0]
  return undefined
}

/** Server page for artist registration, redirecting authenticated users to studio or onboarding. */
export default async function SignupPage(
  props: {
    searchParams?: Promise<{ template?: string | string[]; error?: string | string[] }>
  }
) {
  const searchParams = await props.searchParams;
  const user = await getSessionUserFromCookies(await cookies())
  if (user) {
    const artists = await getArtistsByUserId(user.id)
    redirect(artists.length > 0 ? '/studio' : '/onboarding')
  }

  const rawTemplate = pickQueryParam(searchParams?.template)
  const initialTemplate =
    rawTemplate && (VALID_TEMPLATES as readonly string[]).includes(rawTemplate)
      ? rawTemplate
      : undefined
  const initialError = pickQueryParam(searchParams?.error)

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4 py-12 text-[#161616]">
      <AuthFormCard
        mode="signup"
        initialTemplate={initialTemplate}
        initialError={initialError}
      />
    </main>
  )
}
