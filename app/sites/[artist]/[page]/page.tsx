import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getStorageAdapter } from '@/lib/storage'
import { getWorksRepository } from '@/lib/works/repository'
import { getShowcaseDemoConfig, getShowcaseDemoWorks } from '@/lib/demo/demo-fallback'
import MinimalGallery from '@/components/templates/minimal-gallery'
import EditorialTemplate from '@/components/templates/editorial'
import ImmersiveTemplate from '@/components/templates/immersive'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0

type Props = { params: Promise<{ artist: string; page: string }> }

async function safeGetPublished(slug: string) {
  try {
    const stored = await getStorageAdapter().getPublished(slug)
    if (stored) return stored
  } catch (err) {
    console.error(`[sites/${slug}/page] getPublished failed:`, err)
  }
  return getShowcaseDemoConfig(slug)
}

async function safeGetWorks(slug: string) {
  try {
    const stored = await getWorksRepository().getWorks(slug)
    if (stored.length > 0) return stored
  } catch (err) {
    console.error(`[sites/${slug}/page] getWorks failed:`, err)
  }
  return getShowcaseDemoWorks(slug)
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const config = await safeGetPublished(params.artist)
  const page = config?.pages?.find((p) => p.slug === params.page && !p.isHome)
  const title =
    page?.seo?.title ?? page?.title ?? config?.identity.siteTitle ?? params.artist
  const description = page?.seo?.description
  const ogImage = page?.seo?.ogImageUrl ?? config?.identity.ogImageUrl ?? config?.identity.coverImageUrl

  return {
    title,
    ...(description ? { description } : {}),
    openGraph: {
      title,
      ...(description ? { description } : {}),
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
      type: 'website',
    },
    ...(config?.identity.faviconUrl ? { icons: { icon: config.identity.faviconUrl } } : {}),
  }
}

export default async function ArtistSubPage(props: Props) {
  const params = await props.params;
  const config = await safeGetPublished(params.artist)
  if (!config) notFound()

  const page = config.pages?.find((p) => p.slug === params.page && !p.isHome)
  if (!page) notFound()

  const works = await safeGetWorks(params.artist)

  if (config.template === 'minimal-gallery') {
    return <MinimalGallery config={config} page={page} works={works} artistSlug={params.artist} />
  }
  if (config.template === 'editorial') {
    return <EditorialTemplate config={config} page={page} works={works} artistSlug={params.artist} />
  }
  if (config.template === 'immersive') {
    return <ImmersiveTemplate config={config} page={page} works={works} artistSlug={params.artist} />
  }

  return <main style={{ padding: '2rem' }}><h1>Sitio en construccion</h1></main>
}
