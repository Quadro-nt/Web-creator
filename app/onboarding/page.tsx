import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { OnboardingForm } from '@/app/onboarding/OnboardingForm'
import { getSessionUserFromCookies, hasRefreshCookie } from '@/lib/auth/session'
import {
  getArtistsByUserId,
  type TemplateChoice,
} from '@/lib/onboarding/artist-onboarding'

export const dynamic = 'force-dynamic'

const VALID_TEMPLATES = new Set<TemplateChoice>([
  'minimal-gallery',
  'editorial',
  'immersive',
])

function parseTemplateParam(
  value: string | string[] | undefined
): TemplateChoice | undefined {
  const raw = typeof value === 'string' ? value : Array.isArray(value) ? value[0] : undefined
  if (!raw || !VALID_TEMPLATES.has(raw as TemplateChoice)) {
    return undefined
  }
  return raw as TemplateChoice
}

/** Server page for artist onboarding, allowing authenticated users to create their first or additional site. */
export default async function OnboardingPage(
  props: {
    searchParams?: Promise<{ template?: string | string[] }>
  }
) {
  const searchParams = await props.searchParams;
  const cookieStore = await cookies()
  const user = await getSessionUserFromCookies(cookieStore)
  if (!user) {
    if (hasRefreshCookie(cookieStore)) {
      redirect('/api/auth/refresh?next=/onboarding')
    }
    redirect('/login')
  }

  const existingSites = await getArtistsByUserId(user.id)
  const initialTemplate = parseTemplateParam(searchParams?.template)

  return (
    <main className="min-h-screen bg-[#FFFFFF] px-4 py-10 text-[#0E0706] sm:py-14">
      <OnboardingForm
        userEmail={user.email}
        initialTemplate={initialTemplate}
        existingSiteCount={existingSites.length}
      />
    </main>
  )
}
