import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals'
import { act, render, screen, fireEvent } from '@testing-library/react'
import WorksManager from '../WorksManager'
import type { Artwork } from '@/lib/schemas/works.schema'

const sampleWorks: Artwork[] = [
  {
    slug: 'aurora-andina',
    title: 'Aurora Andina',
    year: 2025,
    medium: 'Óleo sobre lino',
    dimensions: '100 × 80 cm',
    currency: 'PEN',
    sold: false,
    images: ['https://example.com/aurora.jpg'],
    tags: [],
  },
]

describe('WorksManager delete confirmation', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('requires 2-step confirmation to delete an artwork and supports Cancel and 4s auto-reset', () => {
    const onWorksChange = jest.fn()
    render(
      <WorksManager
        artistSlug="luna-vega"
        works={sampleWorks}
        onWorksChange={onWorksChange}
        onOpenMediaPicker={jest.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar obra Aurora Andina' }))
    expect(onWorksChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '¿Confirmar?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onWorksChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: '¿Confirmar?' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar obra Aurora Andina' }))
    expect(screen.getByRole('button', { name: '¿Confirmar?' })).toBeTruthy()
    act(() => {
      jest.advanceTimersByTime(4000)
    })
    expect(screen.queryByRole('button', { name: '¿Confirmar?' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar obra Aurora Andina' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Confirmar?' }))
    expect(onWorksChange).toHaveBeenCalledWith([])
  })
})
