'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DeleteSiteModal } from '@/components/studio/DeleteSiteModal'
import { SiteCard } from '@/components/studio/SiteCard'
import { SiteListItem } from '@/components/studio/SiteListItem'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

export type StudioDashboardProps = {
  artists: ArtistSummary[]
  userEmail: string
}

/** Multi-site Studio dashboard listing the featured site, remaining sites, and delete modal. */
export default function StudioDashboard({ artists, userEmail }: StudioDashboardProps) {
  const router = useRouter()
  const [artistToDelete, setArtistToDelete] = useState<ArtistSummary | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const featured = artists[0]
  const others = artists.slice(1)

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      setLoggingOut(false)
      router.push('/login')
      router.refresh()
    }
  }

  async function handleConfirmDelete(confirmSlug: string) {
    if (!artistToDelete || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      const res = await fetch(`/api/artists/${encodeURIComponent(artistToDelete.slug)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmSlug }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setDeleteError(data.error ?? 'No se pudo borrar el sitio.')
        return
      }
      setArtistToDelete(null)
      router.refresh()
    } catch {
      setDeleteError('No pudimos conectarnos con el servidor.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#161616]">
      <nav
        aria-label="Quadro Studio"
        className="flex min-h-[44px] flex-wrap items-center justify-between gap-3 border-b border-[#2B2926] bg-[#161616] px-4 py-2 text-[#FAF8F5]"
      >
        <Link
          href="/studio"
          className="text-xs font-bold tracking-[0.14em] text-[#FAF8F5] no-underline"
        >
          QUADRO STUDIO
        </Link>

        <div className="flex items-center gap-3">
          <a
            href="https://quadro-nt.com/qatalog"
            rel="noopener noreferrer"
            className="rounded-md border border-[#3A3530] px-2.5 py-1 text-xs font-medium text-[#FAF8F5] transition hover:border-[#6B645A] hover:bg-[#24211E]"
          >
            Qatalog
          </a>
          <a
            href="https://quadro-nt.com/entrar-como"
            rel="noopener noreferrer"
            className="rounded-md border border-[#3A3530] px-2.5 py-1 text-xs font-medium text-[#D8D1C7] transition hover:border-[#6B645A] hover:bg-[#24211E]"
          >
            Cambiar espacio
          </a>
          <span className="hidden text-xs text-[#C2B9AD] md:inline">{userEmail}</span>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="rounded-md border border-[#3A3530] bg-[#24211E] px-2.5 py-1 text-xs font-medium text-[#FAF8F5] transition hover:border-[#6B645A] disabled:opacity-70"
          >
            Cerrar sesión
          </button>
        </div>
      </nav>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-tight text-[#161616]">
              Mis sitios
            </h1>
            <p className="mt-1 text-sm text-[#161616]/65">
              Administra tus portafolios y abre el editor visual de cada sitio.
            </p>
          </div>
          <Link
            href="/onboarding"
            className="inline-flex items-center rounded-xl bg-[#161616] px-4 py-2.5 text-xs font-medium text-[#FAF8F5] transition hover:bg-[#9A5220]"
          >
            + Nuevo sitio
          </Link>
        </div>

        {featured ? (
          <SiteCard
            artist={featured}
            onRequestDelete={(artist) => {
              setDeleteError(null)
              setArtistToDelete(artist)
            }}
          />
        ) : null}

        {others.length > 0 && (
          <section aria-labelledby="other-sites-heading" className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="other-sites-heading"
                className="text-xs font-semibold uppercase tracking-[0.16em] text-[#161616]/65"
              >
                OTROS SITIOS ({others.length})
              </h2>
            </div>
            <ul className="divide-y divide-[#161616]/10 rounded-2xl border border-[#161616]/12 bg-white shadow-sm">
              {others.map((artist) => (
                <SiteListItem
                  key={artist.slug}
                  artist={artist}
                  onRequestDelete={(item) => {
                    setDeleteError(null)
                    setArtistToDelete(item)
                  }}
                />
              ))}
            </ul>
          </section>
        )}
      </main>

      <DeleteSiteModal
        artist={artistToDelete}
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteError(null)
            setArtistToDelete(null)
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
