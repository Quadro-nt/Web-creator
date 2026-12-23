import { describe, it, expect, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { QuadroLoader } from '../QuadroLoader'

describe('QuadroLoader', () => {
  it('renders official Q mark image with status message and cancel action', () => {
    const onCancel = jest.fn()
    render(
      <QuadroLoader
        size="lg"
        message="Diseñando tu sitio…"
        submessage="Podrás revisar antes de aplicar"
        onCancel={onCancel}
      />
    )

    expect(screen.getByTestId('quadro-q-loader')).toBeTruthy()
    expect(screen.getByAltText('Quadro cargando').getAttribute('src')).toBe('/brand/q-mark-black.png')
    expect(screen.getByText('Diseñando tu sitio…')).toBeTruthy()
    expect(screen.getByText('Podrás revisar antes de aplicar')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar solicitud' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('renders inline layout cleanly for chat bubbles', () => {
    render(
      <QuadroLoader
        size="sm"
        layout="inline"
        testId="inline-q"
        message="Analizando tu pedido…"
      />
    )

    expect(screen.getByTestId('inline-q')).toBeTruthy()
    expect(screen.getByText('Analizando tu pedido…')).toBeTruthy()
  })
})
