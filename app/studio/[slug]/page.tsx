import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import EditorClient from '@/app/editor/[token]/EditorClient'
import {
  SESSION_SENTINEL_TOKEN,
  getSessionUserFromCookies,
  hasRefreshCookie,
} from '@/lib/auth/session'
import {
  getArtistBySlugAndUserId,
  getArtistsByUserId,
} from '@/lib/onboarding/artist-onboarding'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import { getStorageAdapter } from '@/lib/storage'
import { getWorksRepository } from '@/lib/works/repository'
import StudioTopBar from './StudioTopBar'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0

type Props = {
  params: Promise<{ slug: string }>
}

/** Authenticated studio editor page for a specific site owned by the user. */
export default async function StudioEditorPage(props: Props) {
  const params = await props.params;
  const cookieStore = await cookies()
  const user = await getSessionUserFromCookies(cookieStore)

  if (!user) {
    if (hasRefreshCookie(cookieStore)) {
      redirect(`/api/auth/refresh?next=${encodeURIComponent(`/studio/${params.slug}`)}`)
    }
    redirect('/login')
  }

  const current = await getArtistBySlugAndUserId(params.slug, user.id)
  if (!current) {
    notFound()
  }

  const allArtists = await getArtistsByUserId(user.id)
  const others = allArtists
    .filter((artist) => artist.slug !== current.slug)
    .map((artist) => ({ slug: artist.slug, displayName: artist.displayName }))

  const storage = getStorageAdapter()
  const worksRepo = getWorksRepository()
  const [draft, published, works] = await Promise.all([
    storage.getDraft(current.slug),
    storage.getPublished(current.slug),
    worksRepo.getWorks(current.slug),
  ])
  const config = draft ?? published ?? defaultSiteConfig

  return (
    <div
      style={{
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <StudioTopBar
        currentArtist={{ slug: current.slug, displayName: current.displayName }}
        otherArtists={others}
        userEmail={user.email}
      />
      <EditorClient
        initialConfig={config}
        publishedConfig={published}
        artistSlug={current.slug}
        editorToken={SESSION_SENTINEL_TOKEN}
        works={works}
        embeddedInStudio
      />
    </div>
  )
}
