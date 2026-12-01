'use client'

import type { ArtistSiteStatus } from '@/lib/onboarding/artist-onboarding'

const STATUS_META: Record<
  ArtistSiteStatus,
  { label: string; bg: string; fg: string; border: string; filled: boolean }
> = {
  published: {
    label: 'Publicado',
    bg: '#ECFDF3',
    fg: '#14532D',
    border: '#BBF7D0',
    filled: true,
  },
  'draft-only': {
    label: 'Solo borrador',
    bg: '#F3F4F6',
    fg: '#374151',
    border: '#E5E7EB',
    filled: false,
  },
  'pending-draft': {
    label: 'Borrador pendiente',
    bg: '#FEF3C7',
    fg: '#78350F',
    border: '#FDE68A',
    filled: true,
  },
}

/** Accessible status badge for artist sites (published, draft-only, or pending-draft). */
export function SiteStatusBadge({ status }: { status: ArtistSiteStatus }) {
  const meta = STATUS_META[status]
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
      style={{
        backgroundColor: meta.bg,
        color: meta.fg,
        borderColor: meta.border,
      }}
    >
      <span
        aria-hidden="true"
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={
          meta.filled
            ? { backgroundColor: meta.fg }
            : { border: `1.5px solid ${meta.fg}`, backgroundColor: 'transparent' }
        }
      />
      <span>{meta.label}</span>
    </span>
  )
}
