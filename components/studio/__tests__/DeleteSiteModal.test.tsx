import { describe, it, expect, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { DeleteSiteModal } from '../DeleteSiteModal'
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

describe('DeleteSiteModal', () => {
  it('disables submit until case-sensitive slug matches (with trim)', () => {
    const onConfirm = jest.fn<(confirmSlug: string) => void>()
    const onCancel = jest.fn<() => void>()

    render(
      <DeleteSiteModal
        artist={SAMPLE_ARTIST}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    const confirmBtn = screen.getByRole('button', { name: 'Borrar sitio' })
    const input = screen.getByLabelText(/Para confirmar, escribí el slug exacto/i)

    expect(confirmBtn).toBeDisabled()

    fireEvent.change(input, { target: { value: 'LIONEL-ARTS' } })
    expect(confirmBtn).toBeDisabled()

    fireEvent.change(input, { target: { value: '  lionel-arts  ' } })
    expect(confirmBtn).toBeEnabled()

    fireEvent.click(confirmBtn)
    expect(onConfirm).toHaveBeenCalledWith('lionel-arts')
  })

  it('calls onCancel when clicking Cancelar without calling onConfirm', () => {
    const onConfirm = jest.fn<(confirmSlug: string) => void>()
    const onCancel = jest.fn<() => void>()

    render(
      <DeleteSiteModal
        artist={SAMPLE_ARTIST}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
