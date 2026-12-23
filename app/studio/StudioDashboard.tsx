'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DeleteSiteModal } from '@/components/studio/DeleteSiteModal'
import { PayoutAccountCard } from '@/components/studio/PayoutAccountCard'
import { SiteCard } from '@/components/studio/SiteCard'
import { SiteListItem } from '@/components/studio/SiteListItem'
import { SearchExpand } from '@/components/ui/craft'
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
  const [searchQuery, setSearchQuery] = useState('')

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredArtists = normalizedQuery
    ? artists.filter((artist) => {
        const hay = `${artist.displayName ?? ''} ${artist.slug}`.toLowerCase()
        return hay.includes(normalizedQuery)
      })
    : artists

  const featured = filteredArtists[0]
  const others = filteredArtists.slice(1)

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
    <div className="min-h-screen bg-[#FFFFFF] text-[#0E0706]">
      <nav
        aria-label="Quadro Studio"
        className="flex min-h-[44px] flex-wrap items-center justify-between gap-3 border-b border-[#2A2422] bg-[#0E0706] px-4 py-2 text-white"
      >
        <Link
          href="/studio"
          className="text-xs font-bold tracking-[0.14em] text-white no-underline"
        >
          QUADRO STUDIO
        </Link>

        <div className="flex items-center gap-3">
          <a
            href="https://quadro-nt.com/qatalog"
            rel="noopener noreferrer"
            className="rounded-md border border-[#3F3836] px-2.5 py-1 text-xs font-medium text-white transition hover:border-[#AF7D96] hover:bg-[#2A2422]"
          >
            Qatalog
          </a>
          <a
            href="https://quadro-nt.com/entrar-como"
            rel="noopener noreferrer"
            className="rounded-md border border-[#3F3836] px-2.5 py-1 text-xs font-medium text-[#D4D4D8] transition hover:border-[#AF7D96] hover:bg-[#2A2422]"
          >
            Cambiar espacio
          </a>
          <span className="hidden text-xs text-[#A1A1AA] md:inline">{userEmail}</span>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="rounded-md border border-[#3F3836] bg-[#2A2422] px-2.5 py-1 text-xs font-medium text-white transition hover:border-[#AF7D96] disabled:opacity-70"
          >
            Cerrar sesión
          </button>
        </div>
      </nav>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-tight text-[#0E0706]">
              Mis sitios
            </h1>
            <p className="mt-1 text-sm text-[#58585F]">
              Administra tus portafolios y abre el editor visual de cada sitio.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {artists.length > 1 && (
              <SearchExpand
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Buscar sitio..."
                ariaLabel="Buscar sitio"
                className="w-44 sm:w-52"
              />
            )}
            <Link
              href="/onboarding"
              className="inline-flex items-center rounded-xl bg-[#0E0706] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#2A2422]"
            >
              + Nuevo sitio
            </Link>
          </div>
        </div>

        {normalizedQuery && filteredArtists.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#F9F9F9] px-6 py-10 text-center">
            <p className="text-sm text-[#58585F]">
              No encontramos sitios que coincidan con &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3 rounded-lg border border-[#D4D4D8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0E0706] transition hover:border-[#0E0706]"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : featured ? (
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
        <PayoutAccountCard />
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
