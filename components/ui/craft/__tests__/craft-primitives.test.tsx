import { describe, it, expect, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import {
  EditorCommandPalette,
  MotionProvider,
  SearchExpand,
  TabPillGlide,
  ToastProvider,
  useToast,
  type CommandPaletteItem,
} from '../index'

function TabsHarness() {
  const [active, setActive] = useState<'a' | 'b' | 'c'>('a')
  return (
    <MotionProvider>
      <TabPillGlide
        layoutId="test-pill"
        ariaLabel="Pestañas de prueba"
        activeId={active}
        onChange={setActive}
        items={[
          { id: 'a', label: 'Uno' },
          { id: 'b', label: 'Dos' },
          { id: 'c', label: 'Tres' },
        ]}
      />
    </MotionProvider>
  )
}

function SearchHarness() {
  const [val, setVal] = useState('')
  return (
    <SearchExpand
      value={val}
      onChange={setVal}
      ariaLabel="Buscar prueba"
      placeholder="Buscar..."
    />
  )
}

function ToastHarness({ onUndo }: { onUndo: () => void }) {
  const { showToast } = useToast()
  return (
    <button
      type="button"
      onClick={() =>
        showToast({
          title: 'Sección eliminada',
          tone: 'info',
          actionLabel: 'Deshacer',
          onAction: onUndo,
        })
      }
    >
      Trigger
    </button>
  )
}

function PaletteHarness({ items }: { items: CommandPaletteItem[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span>{open ? 'OPEN' : 'CLOSED'}</span>
      <EditorCommandPalette open={open} onOpenChange={setOpen} items={items} />
    </>
  )
}

describe('UI Craft primitives', () => {
  it('TabPillGlide switches tabs on click and ArrowRight/ArrowLeft', () => {
    render(<TabsHarness />)
    const tabA = screen.getByRole('tab', { name: 'Uno' })
    const tabB = screen.getByRole('tab', { name: 'Dos' })
    const tabC = screen.getByRole('tab', { name: 'Tres' })

    expect(tabA.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tabA, { key: 'ArrowRight' })
    expect(tabB.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tabB, { key: 'ArrowLeft' })
    expect(tabA.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(tabC)
    expect(tabC.getAttribute('aria-selected')).toBe('true')
  })

  it('SearchExpand expands on / shortcut, filters, and clears with ×', () => {
    render(<SearchHarness />)
    fireEvent.keyDown(window, { key: '/' })
    const input = screen.getByRole('searchbox', { name: 'Buscar prueba' }) as HTMLInputElement
    fireEvent.change(input, { target: { value: 'galeria' } })
    expect(input.value).toBe('galeria')

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    expect(input.value).toBe('')
  })

  it('EditorCommandPalette opens on Ctrl+K, filters commands, and invokes action on Enter', () => {
    const onSelect = jest.fn()
    render(
      <PaletteHarness
        items={[
          { id: '1', group: 'Acciones', label: 'Publicar sitio', onSelect },
          { id: '2', group: 'Paneles', label: 'Ir a Obras', onSelect: jest.fn() },
        ]}
      />
    )
    expect(screen.getByText('CLOSED')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Paleta de comandos del editor' })).toBeTruthy()

    const input = screen.getByRole('textbox', { name: 'Filtrar comandos' })
    fireEvent.change(input, { target: { value: 'Publicar' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.getByText('CLOSED')).toBeTruthy()
  })

  it('ToastStack shows undo toast and triggers callback', () => {
    const onUndo = jest.fn()
    render(
      <MotionProvider>
        <ToastProvider>
          <ToastHarness onUndo={onUndo} />
        </ToastProvider>
      </MotionProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Trigger' }))
    expect(screen.getByText('Sección eliminada')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(onUndo).toHaveBeenCalledTimes(1)
  })
})
