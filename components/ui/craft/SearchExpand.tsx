'use client'

import { useEffect, useRef, useState } from 'react'

interface SearchExpandProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  alwaysExpanded?: boolean
  enableShortcut?: boolean
  className?: string
  inputId?: string
}

function isTypingElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    el.isContentEditable
  )
}

export function SearchExpand({
  value,
  onChange,
  placeholder = 'Buscar...',
  ariaLabel = 'Buscar',
  alwaysExpanded = false,
  enableShortcut = true,
  className = '',
  inputId,
}: SearchExpandProps) {
  const [expanded, setExpanded] = useState(alwaysExpanded || value.length > 0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const isOpen = alwaysExpanded || expanded || value.length > 0

  useEffect(() => {
    if (!enableShortcut) return
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingElement(event.target)) return
      event.preventDefault()
      setExpanded(true)
      window.requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enableShortcut])

  const handleOpen = () => {
    setExpanded(true)
    window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
  }

  const handleClear = () => {
    onChange('')
    inputRef.current?.focus()
  }

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return
    if (value.length > 0) {
      event.preventDefault()
      onChange('')
    } else if (!alwaysExpanded) {
      event.preventDefault()
      setExpanded(false)
      inputRef.current?.blur()
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        aria-label={ariaLabel}
        title={`${ariaLabel} (/)`}
        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#58585F] transition-colors hover:border-[#D4D4D8] hover:text-[#0E0706] ${className}`}
      >
        <svg
          width="14"
          height="14"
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
        <span className="hidden sm:inline">Buscar</span>
        {enableShortcut && (
          <kbd className="hidden rounded border border-[#E4E4E7] bg-[#F4F4F6] px-1 py-0.5 font-mono text-[10px] leading-none text-[#58585F] sm:inline">
            /
          </kbd>
        )}
      </button>
    )
  }

  return (
    <div
      className={`relative flex items-center rounded-lg border border-[#D4D4D8] bg-white transition-shadow focus-within:border-[#AF7D96] focus-within:ring-2 focus-within:ring-[#AF7D96]/25 ${className}`}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="pointer-events-none ml-2.5 shrink-0 text-[#58585F]"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleInputKeyDown}
        onBlur={() => {
          if (!alwaysExpanded && value.length === 0) {
            setExpanded(false)
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-h-[34px] w-full bg-transparent px-2 py-1 text-xs text-[#0E0706] placeholder:text-[#71717A] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value.length > 0 ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="Limpiar búsqueda"
          className="mr-1.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#58585F] transition-colors hover:bg-[#F4F4F6] hover:text-[#0E0706]"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      ) : (
        enableShortcut && (
          <kbd className="mr-2 hidden shrink-0 rounded border border-[#E4E4E7] bg-[#F4F4F6] px-1 py-0.5 font-mono text-[10px] leading-none text-[#58585F] sm:inline">
            /
          </kbd>
        )
      )}
    </div>
  )
}
