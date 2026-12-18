import { redirect } from 'next/navigation'
import { validateEditorToken } from '@/lib/auth/token-validator'
import { getStorageAdapter } from '@/lib/storage'
import { getWorksRepository } from '@/lib/works/repository'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import EditorClient from './EditorClient'

type Props = {
  params: Promise<{ token: string }>
}

export default async function EditorPage(props: Props) {
  const params = await props.params;
  if (
    process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL === 'false' ||
    (process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_LEGACY_EDITOR_TOKEN_URL !== 'true')
  ) {
    redirect('/login?error=legacy_token_deprecated')
  }

  const slug = await validateEditorToken(params.token)

  if (!slug) {
    return (
      <main style={{ padding: '4rem 2rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Acceso denegado</h1>
        <p style={{ opacity: 0.7 }}>El token proporcionado no es válido.</p>
      </main>
    )
  }

  const storage = getStorageAdapter()
  const [draft, published] = await Promise.all([
    storage.getDraft(slug),
    storage.getPublished(slug),
  ])
  const config = draft ?? published ?? defaultSiteConfig

  const worksRepo = getWorksRepository()
  const works = await worksRepo.getWorks(slug)

  return (
    <EditorClient
      initialConfig={config}
      publishedConfig={published}
      artistSlug={slug}
      editorToken={params.token}
      works={works}
    />
  )
}
