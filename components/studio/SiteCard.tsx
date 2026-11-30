'use client'

import Link from 'next/link'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'
import { SiteActionsMenu } from './SiteActionsMenu'
import { SiteStatusBadge } from './SiteStatusBadge'

export type SiteCardProps = {
  artist: ArtistSummary
  onRequestDelete: (artist: ArtistSummary) => void
}

/** Featured card highlighting the artist's most recently updated site. */
export function SiteCard({ artist, onRequestDelete }: SiteCardProps) {
  const title = artist.displayName?.trim() || artist.slug
  const subdomain = `${artist.slug}.quadro-nt.com`

  return (
    <article
      aria-label={`Sitio destacado: ${title}`}
      className="flex flex-col gap-5 rounded-2xl border border-[#161616]/12 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6"
    >
      <div
        className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl border border-[#161616]/10 sm:h-[180px] sm:w-[180px]"
        style={{
          background: artist.coverImageUrl
            ? '#EFE9E0'
            : `linear-gradient(135deg, ${artist.backgroundColor} 0%, ${artist.accentColor}33 100%)`,
        }}
      >
        {artist.coverImageUrl ? (
          <img
            src={artist.coverImageUrl}
            alt={`Portada de ${title}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-4">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: artist.accentColor }}
            />
            <span className="font-serif text-3xl text-[#161616]/80">Aa</span>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A5220]">
            Más reciente
          </span>
          <SiteStatusBadge status={artist.status} />
        </div>

        <div>
          <h2 className="truncate font-serif text-2xl font-normal text-[#161616]">{title}</h2>
          <p className="mt-0.5 truncate text-sm text-[#161616]/65">{subdomain}</p>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <Link
            href={`/studio/${artist.slug}`}
            className="inline-flex items-center rounded-lg bg-[#161616] px-4 py-2 text-xs font-medium text-[#FAF8F5] transition hover:bg-[#9A5220]"
          >
            Editar →
          </Link>
          <a
            href={`/sites/${artist.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg border border-[#161616]/18 bg-white px-3.5 py-2 text-xs font-medium text-[#161616] transition hover:border-[#161616]/40"
          >
            Ver sitio público ↗
          </a>
          <SiteActionsMenu artist={artist} onRequestDelete={onRequestDelete} />
        </div>
      </div>
    </article>
  )
}
