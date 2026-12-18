import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})
const mockCookies = jest.fn(() => ({ get: () => undefined }))
const mockGetSessionUserFromCookies = jest.fn<() => Promise<{ id: string; email: string } | null>>()
const mockHasRefreshCookie = jest.fn<() => boolean>(() => false)
const mockGetArtistsByUserId = jest.fn<() => Promise<ArtistSummary[]>>()

jest.mock('next/headers', () => ({
  cookies: () => mockCookies(),
}))

jest.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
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
    getArtistsByUserId: () => mockGetArtistsByUserId(),
  }
})

let StudioDashboardPage: () => Promise<React.JSX.Element>

beforeAll(async () => {
  StudioDashboardPage = (await import('@/app/studio/page')).default
})

describe('StudioDashboardPage (/studio)', () => {
  beforeEach(() => {
    mockRedirect.mockClear()
    mockGetSessionUserFromCookies.mockReset()
    mockHasRefreshCookie.mockReset()
    mockHasRefreshCookie.mockReturnValue(false)
    mockGetArtistsByUserId.mockReset()
  })

  it('redirects to /login when there is no session user or refresh cookie', async () => {
    mockGetSessionUserFromCookies.mockResolvedValue(null)
    await expect(StudioDashboardPage()).rejects.toThrow('REDIRECT:/login')
  })

  it('redirects to /onboarding when authenticated user has 0 sites', async () => {
    mockGetSessionUserFromCookies.mockResolvedValue({ id: 'u1', email: 'a@b.com' })
    mockGetArtistsByUserId.mockResolvedValue([])
    await expect(StudioDashboardPage()).rejects.toThrow('REDIRECT:/onboarding')
  })

  it('renders StudioDashboard with featured and secondary sites when user has sites', async () => {
    mockGetSessionUserFromCookies.mockResolvedValue({ id: 'u1', email: 'lionel@quadro-nt.com' })
    mockGetArtistsByUserId.mockResolvedValue([
      {
        slug: 'lionel-arts',
        displayName: 'Lionel Arts',
        updatedAt: '2026-11-26T12:00:00Z',
        template: 'minimal-gallery',
        coverImageUrl: null,
        accentColor: '#c47a3a',
        backgroundColor: '#faf7f2',
        status: 'published',
      },
      {
        slug: 'nocturnas',
        displayName: 'Serie Nocturnas',
        updatedAt: '2026-11-25T12:00:00Z',
        template: 'immersive',
        coverImageUrl: null,
        accentColor: '#d4a373',
        backgroundColor: '#111111',
        status: 'draft-only',
      },
    ])

    const tree = await StudioDashboardPage()
    render(tree)

    expect(screen.getByRole('heading', { name: 'Mis sitios' })).toBeTruthy()
    expect(screen.getByText('Lionel Arts')).toBeTruthy()
    expect(screen.getByText('Serie Nocturnas')).toBeTruthy()
    expect(screen.getByText('OTROS SITIOS (1)')).toBeTruthy()
  })
})
