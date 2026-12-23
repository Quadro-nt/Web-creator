import { afterEach, beforeEach, describe, it, expect, jest } from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react'
import {
  DeleteSiteModal,
  HOLD_TO_DELETE_MS,
  SHATTER_ANIMATION_MS,
} from '../DeleteSiteModal'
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
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('cancels without calling onConfirm when released before 3 seconds', () => {
    const onConfirm = jest.fn<(confirmSlug: string) => void>()
    const onCancel = jest.fn<() => void>()

    render(
      <DeleteSiteModal
        artist={SAMPLE_ARTIST}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    const holdBtn = screen.getByTestId('hold-delete-button')
    fireEvent.pointerDown(holdBtn, { button: 0, pointerType: 'mouse' })

    act(() => {
      jest.advanceTimersByTime(1500)
    })

    expect(holdBtn.getAttribute('data-state')).toBe('holding')

    fireEvent.pointerUp(holdBtn)

    act(() => {
      jest.advanceTimersByTime(HOLD_TO_DELETE_MS + SHATTER_ANIMATION_MS)
    })

    expect(onConfirm).not.toHaveBeenCalled()
    expect(holdBtn.getAttribute('data-state')).toBe('idle')
    expect(screen.getByText(/Soltaste antes de completar los 3 segundos/i)).toBeTruthy()
  })

  it('shatters the button after holding 3 full seconds and calls onConfirm with artist slug', () => {
    const onConfirm = jest.fn<(confirmSlug: string) => void>()
    const onCancel = jest.fn<() => void>()

    render(
      <DeleteSiteModal
        artist={SAMPLE_ARTIST}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    const holdBtn = screen.getByTestId('hold-delete-button')
    fireEvent.pointerDown(holdBtn, { button: 0, pointerType: 'mouse' })

    act(() => {
      jest.advanceTimersByTime(HOLD_TO_DELETE_MS + 60)
    })

    // Shatter state is rendered before onConfirm executes
    expect(screen.getByTestId('delete-button-shattered')).toBeTruthy()
    expect(onConfirm).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(SHATTER_ANIMATION_MS + 20)
    })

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
