import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})
const mockNotFound = jest.fn(() => {
  throw new Error('NOT_FOUND')
})
const mockCookies = jest.fn(() => ({ get: () => undefined }))
const mockGetSessionUserFromCookies = jest.fn<() => Promise<{ id: string; email: string } | null>>()
const mockHasRefreshCookie = jest.fn<() => boolean>(() => false)
const mockGetArtistBySlugAndUserId = jest.fn<() => Promise<ArtistSummary | null>>()
const mockGetArtistsByUserId = jest.fn<() => Promise<ArtistSummary[]>>()

jest.mock('next/headers', () => ({
  cookies: () => mockCookies(),
}))

jest.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  notFound: () => mockNotFound(),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}))

jest.mock('@/lib/auth/session', () => {
  const actual = jest.requireActual('@/lib/auth/session') as Record<string, unknown>
  return {
    ...actual,
    getSessionUserFromCookies: () => mockGetSessionUserFromCookies(),
    hasRefreshCookie: () => mockHasRefreshCookie(),
  }
})

jest.mock('@/lib/onboarding/artist-onboarding', () => {
  const actual = jest.requireActual('@/lib/onboarding/artist-onboarding') as Record<string, unknown>
  return {
    ...actual,
    getArtistBySlugAndUserId: () => mockGetArtistBySlugAndUserId(),
    getArtistsByUserId: () => mockGetArtistsByUserId(),
  }
})

jest.mock('@/lib/storage', () => ({
  getStorageAdapter: () => ({
    getDraft: async () => null,
    getPublished: async () => defaultSiteConfig,
  }),
}))

jest.mock('@/lib/works/repository', () => ({
  getWorksRepository: () => ({
    getWorks: async () => [],
  }),
}))

jest.mock('@/app/editor/[token]/EditorClient', () => ({
  __esModule: true,
  default: ({ artistSlug }: { artistSlug: string }) => (
    <div data-testid="mock-editor-client">Editor:{artistSlug}</div>
  ),
}))

let StudioEditorPage: (props: { params: Promise<{ slug: string }> }) => Promise<React.JSX.Element>

beforeAll(async () => {
  StudioEditorPage = (await import('@/app/studio/[slug]/page')).default
})

describe('StudioEditorPage (/studio/[slug])', () => {
  beforeEach(() => {
    mockRedirect.mockClear()
    mockNotFound.mockClear()
    mockGetSessionUserFromCookies.mockReset()
    mockHasRefreshCookie.mockReset()
    mockHasRefreshCookie.mockReturnValue(false)
    mockGetArtistBySlugAndUserId.mockReset()
    mockGetArtistsByUserId.mockReset()
  })

  it('redirects to /login when unauthenticated', async () => {
    mockGetSessionUserFromCookies.mockResolvedValue(null)
    await expect(StudioEditorPage({ params: Promise.resolve({ slug: 'lionel-arts' }) })).rejects.toThrow(
      'REDIRECT:/login'
    )
  })

  it('calls notFound() when slug does not belong to user', async () => {
    mockGetSessionUserFromCookies.mockResolvedValue({ id: 'u1', email: 'a@b.com' })
    mockGetArtistBySlugAndUserId.mockResolvedValue(null)

    await expect(StudioEditorPage({ params: Promise.resolve({ slug: 'ajeno' }) })).rejects.toThrow('NOT_FOUND')
  })

  it('mounts StudioTopBar and EditorClient when site is owned by user', async () => {
    const owned: ArtistSummary = {
      slug: 'lionel-arts',
      displayName: 'Lionel Arts',
      updatedAt: '2026-11-26T12:00:00Z',
      template: 'minimal-gallery',
      coverImageUrl: null,
      accentColor: '#c47a3a',
      backgroundColor: '#faf7f2',
      status: 'published',
    }
    const other: ArtistSummary = {
      ...owned,
      slug: 'nocturnas',
      displayName: 'Serie Nocturnas',
    }

    mockGetSessionUserFromCookies.mockResolvedValue({ id: 'u1', email: 'lionel@quadro-nt.com' })
    mockGetArtistBySlugAndUserId.mockResolvedValue(owned)
    mockGetArtistsByUserId.mockResolvedValue([owned, other])

    const tree = await StudioEditorPage({ params: Promise.resolve({ slug: 'lionel-arts' }) })
    render(tree)

    expect(screen.getByTestId('mock-editor-client')).toHaveTextContent('Editor:lionel-arts')
    expect(screen.getByRole('link', { name: '← Mis sitios' })).toHaveAttribute('href', '/studio')
    expect(screen.getByRole('button', { name: /Cambiar sitio \(Lionel Arts\)/i })).toBeTruthy()
  })
})
