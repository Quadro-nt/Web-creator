import { describe, it, expect, jest } from '@jest/globals'
import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import MediaPickerModal from '../MediaPickerModal'

describe('MediaPickerModal accessibility', () => {
  it('closes on Escape, traps Tab / Shift+Tab, and restores trigger focus', () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir medios
          </button>
          <MediaPickerModal
            open={open}
            artistSlug="luna-vega"
            onSelect={jest.fn()}
            onClose={() => setOpen(false)}
          />
        </div>
      )
    }

    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Abrir medios' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Selector de imagen' })
    expect(dialog).toBeTruthy()

    const closeBtn = screen.getByRole('button', { name: 'Cerrar' })
    const uploadBtn = screen.getByRole('button', { name: 'Subir imagen' })

    expect(document.activeElement).toBe(closeBtn)

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(uploadBtn)

    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(closeBtn)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})
