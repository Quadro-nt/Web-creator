import { describe, it, expect, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { SiteCard } from '../SiteCard'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

const SAMPLE_ARTIST: ArtistSummary = {
  slug: 'lionel-arts',
  displayName: 'Lionel Arts',
  updatedAt: '2026-11-26T12:00:00Z',
  template: 'minimal-gallery',
  coverImageUrl: null,
  accentColor: '#c47a3a',
  backgroundColor: '#faf7f2',
  status: 'published',
}

describe('SiteCard', () => {
  it('renders site name, subdomain, status badge, edit link, and options menu', () => {
    const onRequestDelete = jest.fn()
    render(<SiteCard artist={SAMPLE_ARTIST} onRequestDelete={onRequestDelete} />)

    expect(screen.getByText('Lionel Arts')).toBeTruthy()
    expect(screen.getByText('lionel-arts.quadro-nt.com')).toBeTruthy()
    expect(screen.getByText('Publicado')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Editar →' })).toHaveAttribute(
      'href',
      '/studio/lionel-arts'
    )
    expect(screen.getByRole('link', { name: 'Ver sitio público ↗' })).toHaveAttribute(
      'href',
      '/sites/lionel-arts'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Opciones de Lionel Arts' }))
    const deleteItem = screen.getByRole('menuitem', { name: 'Borrar sitio' })
    fireEvent.click(deleteItem)
    expect(onRequestDelete).toHaveBeenCalledWith(SAMPLE_ARTIST)
  })
})
