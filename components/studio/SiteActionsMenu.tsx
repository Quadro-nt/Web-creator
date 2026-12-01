'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

type SiteActionsMenuProps = {
  artist: ArtistSummary
  onRequestDelete: (artist: ArtistSummary) => void
}

/** Contextual ⋯ menu for an artist site with Edit, View public site, and Delete actions. */
export function SiteActionsMenu({ artist, onRequestDelete }: SiteActionsMenuProps) {
  const [open, setOpen] = useState(false)
  const label = artist.displayName?.trim() || artist.slug

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open])

  return (
    <div className="relative inline-block">
      <button
        type="button"
        aria-label={`Opciones de ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#161616]/15 bg-white text-sm font-bold text-[#161616] transition hover:border-[#161616]/35 hover:bg-[#FAF8F5]"
      >
        ⋯
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-20"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            aria-label={`Acciones para ${label}`}
            className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[#161616]/15 bg-white py-1.5 shadow-lg"
          >
            <Link
              href={`/studio/${artist.slug}`}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3.5 py-2 text-xs font-medium text-[#161616] hover:bg-[#FAF8F5]"
            >
              Editar
            </Link>
            <a
              href={`/sites/${artist.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3.5 py-2 text-xs font-medium text-[#161616] hover:bg-[#FAF8F5]"
            >
              Ver sitio público ↗
            </a>
            <div className="my-1 border-t border-[#161616]/10" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onRequestDelete(artist)
              }}
              className="block w-full px-3.5 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Borrar sitio
            </button>
          </div>
        </>
      )}
    </div>
  )
}
