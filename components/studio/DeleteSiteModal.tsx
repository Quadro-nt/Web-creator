'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useModalAccessibility } from '@/components/editor/useModalAccessibility'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

export type DeleteSiteModalProps = {
  artist: ArtistSummary | null
  isDeleting?: boolean
  error?: string | null
  onCancel: () => void
  onConfirm: (confirmSlug: string) => Promise<void> | void
}

/** Confirmation modal requiring an exact case-sensitive slug match before permanent deletion. */
export function DeleteSiteModal({
  artist,
  isDeleting = false,
  error = null,
  onCancel,
  onConfirm,
}: DeleteSiteModalProps) {
  const [confirmInput, setConfirmInput] = useState('')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const titleId = useId()
  const inputId = useId()

  useEffect(() => {
    setConfirmInput('')
  }, [artist?.slug])

  useModalAccessibility({
    isOpen: Boolean(artist),
    onClose: () => {
      if (!isDeleting) onCancel()
    },
    containerRef,
    initialFocusRef: inputRef,
  })

  if (!artist) return null

  const title = artist.displayName?.trim() || artist.slug
  const matches = confirmInput.trim() === artist.slug

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!matches || isDeleting) return
    await onConfirm(confirmInput.trim())
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E0706]/50 px-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onCancel()
        }
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-6 text-[#0E0706] shadow-xl"
      >
        <h2 id={titleId} className="font-serif text-xl font-normal text-[#161616]">
          Borrar sitio
        </h2>

        <p className="mt-3 text-sm text-[#161616]/85">
          Vas a borrar permanentemente:
        </p>
        <p className="mt-1 rounded-lg bg-white px-3 py-2 text-sm font-medium text-[#161616] border border-[#161616]/12">
          {title} ({artist.slug}.quadro-nt.com)
        </p>

        <p className="mt-3 text-xs leading-relaxed text-[#161616]/75">
          Se eliminan: configuración publicada, borrador, obras, suscriptores al newsletter y logs de IA. Las imágenes quedan en almacenamiento pero no son accesibles desde la app.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor={inputId}
              className="mb-1.5 block text-xs font-medium text-[#161616]"
            >
              Para confirmar, escribe el slug exacto (<code>{artist.slug}</code>):
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              disabled={isDeleting}
              autoComplete="off"
              spellCheck={false}
              placeholder={artist.slug}
              className="w-full rounded-xl border border-[#161616]/20 bg-white px-3 py-2 text-sm text-[#161616] focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={isDeleting}
              className="rounded-lg border border-[#161616]/20 bg-white px-4 py-2 text-xs font-medium text-[#161616] transition hover:border-[#161616]/40 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!matches || isDeleting}
              className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isDeleting ? 'Borrando...' : 'Borrar sitio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
