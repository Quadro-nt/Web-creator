import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSessionUserFromCookies, hasRefreshCookie } from '@/lib/auth/session'
import { getArtistsByUserId } from '@/lib/onboarding/artist-onboarding'
import StudioDashboard from './StudioDashboard'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0

/** Authenticated multi-site Studio dashboard page. */
export default async function StudioDashboardPage() {
  const cookieStore = await cookies()
  const user = await getSessionUserFromCookies(cookieStore)

  if (!user) {
    if (hasRefreshCookie(cookieStore)) {
      redirect('/api/auth/refresh?next=/studio')
    }
    redirect('/login')
  }

  const artists = await getArtistsByUserId(user.id)

  if (artists.length === 0) {
    redirect('/onboarding')
  }

  return <StudioDashboard artists={artists} userEmail={user.email} />
}
