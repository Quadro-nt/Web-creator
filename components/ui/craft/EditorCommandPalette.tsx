'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

export interface CommandPaletteItem {
  id: string
  group: string
  label: string
  hint?: string
  keywords?: string
  onSelect: () => void
  disabled?: boolean
}

interface CommandPaletteTriggerProps {
  onClick: () => void
  className?: string
}

export function CommandPaletteTrigger({
  onClick,
  className = '',
}: CommandPaletteTriggerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Abrir paleta de comandos"
      title="Paleta de comandos (⌘K / Ctrl+K)"
      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#58585F] transition-colors hover:border-[#D4D4D8] hover:bg-[#F9F9F9] hover:text-[#0E0706] ${className}`}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <span className="hidden md:inline">Buscar</span>
      <kbd className="rounded border border-[#E4E4E7] bg-[#F4F4F6] px-1 py-0.5 font-mono text-[10px] leading-none text-[#58585F]">
        ⌘K
      </kbd>
    </button>
  )
}

interface EditorCommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  items: CommandPaletteItem[]
}

export function EditorCommandPalette({
  open,
  onOpenChange,
  items,
}: EditorCommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const handleGlobalKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange(!open)
      } else if (event.key === 'Escape' && open) {
        event.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', handleGlobalKey)
    return () => window.removeEventListener('keydown', handleGlobalKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      window.requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
  }, [open])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return items
    return items.filter((item) => {
      const hay = `${item.group} ${item.label} ${item.hint ?? ''} ${item.keywords ?? ''}`.toLowerCase()
      return hay.includes(normalized)
    })
  }, [items, query])

  const grouped = useMemo(() => {
    const map = new Map<string, CommandPaletteItem[]>()
    for (const item of filtered) {
      const list = map.get(item.group) ?? []
      list.push(item)
      map.set(item.group, list)
    }
    return Array.from(map.entries())
  }, [filtered])

  const safeActiveIndex = filtered.length === 0 ? -1 : Math.min(activeIndex, filtered.length - 1)

  if (!open) return null

  const runItem = (item: CommandPaletteItem | undefined) => {
    if (!item || item.disabled) return
    onOpenChange(false)
    item.onSelect()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      runItem(filtered[safeActiveIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onOpenChange(false)
    }
  }

  let runningIndex = -1

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0E0706]/35 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false)
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos del editor"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E4E4E7] px-4 py-3">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-[#58585F]"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ir a un panel, página, sección, obra o acción..."
            aria-label="Filtrar comandos"
            className="w-full bg-transparent text-sm text-[#0E0706] placeholder:text-[#71717A] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded border border-[#E4E4E7] bg-[#F4F4F6] px-1.5 py-0.5 font-mono text-[10px] text-[#58585F] hover:text-[#0E0706]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-[#58585F]">
              No hay resultados para &ldquo;{query}&rdquo;.
            </p>
          ) : (
            grouped.map(([group, groupItems]) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                  {group}
                </p>
                <ul role="listbox" aria-label={group}>
                  {groupItems.map((item) => {
                    runningIndex += 1
                    const idx = runningIndex
                    const isActive = idx === safeActiveIndex
                    return (
                      <li key={item.id} role="option" aria-selected={isActive}>
                        <button
                          type="button"
                          disabled={item.disabled}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => runItem(item)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                            item.disabled
                              ? 'cursor-not-allowed text-[#A1A1AA]'
                              : isActive
                                ? 'bg-[#F7F1F4] text-[#7A4E65]'
                                : 'text-[#0E0706] hover:bg-[#F4F4F6]'
                          }`}
                        >
                          <span className="truncate font-medium">{item.label}</span>
                          {item.hint && (
                            <span className="shrink-0 text-[11px] text-[#58585F]">
                              {item.hint}
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
