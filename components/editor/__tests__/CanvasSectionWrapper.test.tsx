import { describe, it, expect, jest } from '@jest/globals'
import { DndContext } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { render, screen, fireEvent } from '@testing-library/react'
import CanvasSectionWrapper from '../CanvasSectionWrapper'
import type { SectionConfig } from '@/lib/schemas/site-config.schema'

const sampleSection: SectionConfig = {
  id: 'cover-1',
  type: 'cover',
  variant: 'minimal',
  visible: true,
  content: { headline: 'Obra Viva', subtitle: 'Taller' },
}

function renderWrapper(overrides?: Partial<React.ComponentProps<typeof CanvasSectionWrapper>>) {
  const props: React.ComponentProps<typeof CanvasSectionWrapper> = {
    section: sampleSection,
    index: 1,
    total: 3,
    isSelected: false,
    onSelect: jest.fn(),
    onMove: jest.fn(),
    onDuplicate: jest.fn(),
    onToggleVisible: jest.fn(),
    onDelete: jest.fn(),
    onPatchContent: jest.fn(),
    children: <div>Contenido sección</div>,
    ...overrides,
  }
  const result = render(
    <DndContext>
      <SortableContext items={[sampleSection.id]} strategy={verticalListSortingStrategy}>
        <CanvasSectionWrapper {...props} />
      </SortableContext>
    </DndContext>
  )
  return { ...result, props }
}

describe('CanvasSectionWrapper accessibility', () => {
  it('exposes group role, tabIndex=0, and accessible section label', () => {
    renderWrapper()
    const group = screen.getByRole('group', { name: 'Sección Portada' })
    expect(group.getAttribute('tabindex')).toBe('0')
  })

  it('shows floating toolbar on keyboard focusWithin and keeps it open when focusing toolbar children', () => {
    renderWrapper()
    const group = screen.getByRole('group', { name: 'Sección Portada' })

    expect(screen.queryByRole('button', { name: 'Duplicar bloque Portada' })).toBeNull()

    fireEvent.focus(group)
    const dupBtn = screen.getByRole('button', { name: 'Duplicar bloque Portada' })
    expect(dupBtn).toBeTruthy()

    // Moving focus to a child button inside the wrapper keeps toolbar visible
    fireEvent.blur(group, { relatedTarget: dupBtn })
    expect(screen.getByRole('button', { name: 'Duplicar bloque Portada' })).toBeTruthy()

    // Leaving the group hides toolbar again
    fireEvent.blur(group, { relatedTarget: document.body })
    expect(screen.queryByRole('button', { name: 'Duplicar bloque Portada' })).toBeNull()
  })

  it('selects section on Enter/Space and reorders with Alt+ArrowUp / Alt+ArrowDown', () => {
    const { props } = renderWrapper({ index: 1, total: 3 })
    const group = screen.getByRole('group', { name: 'Sección Portada' })

    fireEvent.keyDown(group, { key: 'Enter' })
    fireEvent.keyDown(group, { key: ' ' })
    expect(props.onSelect).toHaveBeenCalledTimes(2)

    fireEvent.keyDown(group, { key: 'ArrowUp', altKey: true })
    expect(props.onMove).toHaveBeenCalledWith(-1)

    fireEvent.keyDown(group, { key: 'ArrowDown', altKey: true })
    expect(props.onMove).toHaveBeenCalledWith(1)
  })

  it('does not reorder past first or last bounds on Alt+ArrowUp / Alt+ArrowDown', () => {
    const first = renderWrapper({ index: 0, total: 2 })
    const firstGroup = screen.getAllByRole('group', { name: 'Sección Portada' })[0]
    fireEvent.keyDown(firstGroup, { key: 'ArrowUp', altKey: true })
    expect(first.props.onMove).not.toHaveBeenCalled()

    const last = renderWrapper({ index: 1, total: 2 })
    const lastGroup = screen.getAllByRole('group', { name: 'Sección Portada' })[1]
    fireEvent.keyDown(lastGroup, { key: 'ArrowDown', altKey: true })
    expect(last.props.onMove).not.toHaveBeenCalled()
  })
})
