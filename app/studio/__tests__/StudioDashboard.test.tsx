import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import {
  HOLD_TO_DELETE_MS,
  SHATTER_ANIMATION_MS,
} from '@/components/studio/DeleteSiteModal'
import type { StudioDashboardProps } from '../StudioDashboard'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

const mockPush = jest.fn()
const mockRefresh = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

let StudioDashboard: ComponentType<StudioDashboardProps>

beforeAll(async () => {
  StudioDashboard = (await import('../StudioDashboard')).default
})

const ARTISTS: ArtistSummary[] = [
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
]

describe('StudioDashboard integration', () => {
  const mockFetch = jest.fn<typeof fetch>()

  beforeEach(() => {
    jest.useFakeTimers()
    mockPush.mockReset()
    mockRefresh.mockReset()
    mockFetch.mockReset()
    global.fetch = mockFetch
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('opens DeleteSiteModal from menu, calls DELETE /api/artists/[slug], closes modal and refreshes', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    } as Response)

    render(<StudioDashboard artists={ARTISTS} userEmail="lionel@quadro-nt.com" />)

    expect(screen.getByText('Lionel Arts')).toBeTruthy()
    expect(screen.getByText('Serie Nocturnas')).toBeTruthy()
    expect(screen.getByRole('link', { name: '+ Nuevo sitio' })).toHaveAttribute(
      'href',
      '/onboarding'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Opciones de Serie Nocturnas' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Borrar sitio' }))

    expect(screen.getByRole('dialog', { name: 'Borrar sitio' })).toBeTruthy()

    const holdBtn = screen.getByTestId('hold-delete-button')
    fireEvent.pointerDown(holdBtn, { button: 0, pointerType: 'mouse' })

    act(() => {
      jest.advanceTimersByTime(HOLD_TO_DELETE_MS + SHATTER_ANIMATION_MS + 100)
    })

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/artists/nocturnas',
        expect.objectContaining({
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmSlug: 'nocturnas' }),
        })
      )
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(mockRefresh).toHaveBeenCalledTimes(1)
    })
  })
})
