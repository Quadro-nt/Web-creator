import { describe, it, expect, jest, beforeAll, beforeEach } from '@jest/globals'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import type { StudioTopBarProps } from '../StudioTopBar'

const mockPush = jest.fn()
const mockRefresh = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

let StudioTopBar: ComponentType<StudioTopBarProps>

beforeAll(async () => {
  const mod = await import('../StudioTopBar')
  StudioTopBar = mod.default
})

describe('StudioTopBar', () => {
  const mockFetch = jest.fn<typeof fetch>()

  beforeEach(() => {
    mockPush.mockReset()
    mockRefresh.mockReset()
    mockFetch.mockReset()
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    } as Response)
    global.fetch = mockFetch
  })

  it('renders brand link to /studio, back link, switcher chip closed by default, public link, and email', () => {
    render(
      <StudioTopBar
        currentArtist={{ slug: 'lionel-arts', displayName: 'Lionel Arts' }}
        otherArtists={[{ slug: 'nocturnas', displayName: 'Serie Nocturnas' }]}
        userEmail="lionel@quadro-nt.com"
      />
    )

    expect(screen.getByRole('link', { name: 'QUADRO STUDIO' })).toHaveAttribute('href', '/studio')
    expect(screen.getByRole('link', { name: '← Mis sitios' })).toHaveAttribute('href', '/studio')

    const switcherBtn = screen.getByRole('button', { name: /Cambiar sitio \(Lionel Arts\)/i })
    expect(switcherBtn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).toBeNull()

    const publicLink = screen.getByRole('link', { name: 'Ver sitio público ↗' })
    expect(publicLink).toHaveAttribute('href', '/sites/lionel-arts')
    expect(publicLink).toHaveAttribute('target', '_blank')
    expect(publicLink).toHaveAttribute('rel', 'noopener noreferrer')

    expect(screen.getByText('lionel@quadro-nt.com')).toBeTruthy()
  })

  it('opens switcher menu, navigates to another site or /onboarding, and closes on Escape or outside click', () => {
    render(
      <StudioTopBar
        currentArtist={{ slug: 'lionel-arts', displayName: 'Lionel Arts' }}
        otherArtists={[{ slug: 'nocturnas', displayName: 'Serie Nocturnas' }]}
        userEmail="lionel@quadro-nt.com"
      />
    )

    const switcherBtn = screen.getByRole('button', { name: /Cambiar sitio \(Lionel Arts\)/i })
    fireEvent.click(switcherBtn)

    expect(switcherBtn).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Lionel Arts (actual)')).toBeTruthy()

    fireEvent.click(screen.getByRole('menuitem', { name: /Serie Nocturnas/i }))
    expect(mockPush).toHaveBeenCalledWith('/studio/nocturnas')
    expect(screen.queryByRole('menu')).toBeNull()

    fireEvent.click(switcherBtn)
    fireEvent.click(screen.getByRole('menuitem', { name: /\+ Nuevo sitio/i }))
    expect(mockPush).toHaveBeenCalledWith('/onboarding')

    fireEvent.click(switcherBtn)
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()

    fireEvent.click(switcherBtn)
    fireEvent.click(screen.getByTestId('studio-switcher-backdrop'))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('calls POST /api/auth/logout and redirects to /login when clicking Cerrar sesión', async () => {
    render(
      <StudioTopBar
        currentArtist={{ slug: 'sofia-rios', displayName: null }}
        otherArtists={[]}
        userEmail="sofia@example.com"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
      expect(mockPush).toHaveBeenCalledWith('/login')
      expect(mockRefresh).toHaveBeenCalledTimes(1)
    })
  })
})
