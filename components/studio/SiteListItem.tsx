'use client'

import Link from 'next/link'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'
import { SiteActionsMenu } from './SiteActionsMenu'
import { SiteStatusBadge } from './SiteStatusBadge'

export type SiteListItemProps = {
  artist: ArtistSummary
  onRequestDelete: (artist: ArtistSummary) => void
}

/** Compact list row for secondary artist sites on the Studio dashboard. */
export function SiteListItem({ artist, onRequestDelete }: SiteListItemProps) {
  const title = artist.displayName?.trim() || artist.slug
  const subdomain = `${artist.slug}.quadro-nt.com`

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="truncate text-sm font-semibold text-[#161616]">{title}</span>
          <SiteStatusBadge status={artist.status} />
        </div>
        <p className="mt-0.5 truncate text-xs text-[#161616]/65">{subdomain}</p>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href={`/studio/${artist.slug}`}
          className="inline-flex items-center rounded-lg border border-[#161616]/18 bg-white px-3 py-1.5 text-xs font-medium text-[#161616] transition hover:border-[#161616]/40 hover:bg-[#FAF8F5]"
        >
          Editar →
        </Link>
        <SiteActionsMenu artist={artist} onRequestDelete={onRequestDelete} />
      </div>
    </li>
  )
}
