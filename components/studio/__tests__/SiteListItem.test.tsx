import { describe, it, expect, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { SiteListItem } from '../SiteListItem'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

const SAMPLE_ARTIST: ArtistSummary = {
  slug: 'nocturnas',
  displayName: 'Serie Nocturnas',
  updatedAt: '2026-11-25T12:00:00Z',
  template: 'immersive',
  coverImageUrl: null,
  accentColor: '#d4a373',
  backgroundColor: '#111111',
  status: 'pending-draft',
}

describe('SiteListItem', () => {
  it('renders title, subdomain, pending-draft badge, edit link, and delete menu action', () => {
    const onRequestDelete = jest.fn()
    render(
      <ul>
        <SiteListItem artist={SAMPLE_ARTIST} onRequestDelete={onRequestDelete} />
      </ul>
    )

    expect(screen.getByText('Serie Nocturnas')).toBeTruthy()
    expect(screen.getByText('nocturnas.quadro-nt.com')).toBeTruthy()
    expect(screen.getByText('Borrador pendiente')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Editar →' })).toHaveAttribute(
      'href',
      '/studio/nocturnas'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Opciones de Serie Nocturnas' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Borrar sitio' }))
    expect(onRequestDelete).toHaveBeenCalledWith(SAMPLE_ARTIST)
  })
})
