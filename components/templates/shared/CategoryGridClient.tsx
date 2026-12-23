'use client'

import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { ContentWrapper } from '@/components/ContentWrapper'
import { sanitizeExternalUrl, sanitizeHref } from './template-helpers'

type CategoryCard = {
  title: string
  ctaLabel?: string
  imageUrl?: string
  filterTag?: string
  href?: string
}

type Props = {
  section: SectionConfig
  config: SiteConfig
  works?: Artwork[]
}

export default function CategoryGridClient({ section, config, works = [] }: Props) {
  const cards = Array.isArray(section.content.cards) ? (section.content.cards as CategoryCard[]) : []
  const cols = Number(section.content.columns) || 2
  const isFramed = section.variant === 'framed'
  const visibleWorks = works.filter((w) => !w.hiddenFromWeb)

  if (cards.length === 0) {
    return (
      <section className="qs-section-pad" style={{ padding: '3rem 2rem' }}>
        <ContentWrapper width={config.sizes.contentWidth}>
          <div style={{ padding: '2rem', border: '1px dashed var(--qs-border)', opacity: 0.65, textAlign: 'center', borderRadius: 'var(--radius-card)' }}>
            Agrega tarjetas de series o colecciones desde el inspector.
          </div>
        </ContentWrapper>
      </section>
    )
  }

  return (
    <section className="qs-section-pad" style={{ padding: '3.5rem 2rem' }}>
      <ContentWrapper width={config.sizes.contentWidth}>
        <div
          className="qs-grid-responsive"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, cols))}, 1fr)`,
            gap: '1rem',
          }}
        >
          {cards.map((card, idx) => {
            const tagLower = typeof card.filterTag === 'string' ? card.filterTag.trim().toLowerCase() : ''
            const matchedWork = tagLower
              ? visibleWorks.find(
                  (w) =>
                    (w.series && w.series.toLowerCase().includes(tagLower)) ||
                    w.tags.some((t) => t.toLowerCase().includes(tagLower))
                )
              : visibleWorks[idx % Math.max(1, visibleWorks.length)]
            const imgUrl = sanitizeExternalUrl(card.imageUrl) ?? sanitizeExternalUrl(matchedWork?.images[0])
            const targetHref = sanitizeHref(card.href)
            const hasTag = tagLower.length > 0

            const inner = (
              <div
                style={{
                  position: 'relative',
                  aspectRatio: '4/3',
                  overflow: 'hidden',
                  borderRadius: 'var(--radius-media)',
                  border: isFramed ? '1px solid var(--qs-border)' : 'var(--card-border)',
                  backgroundColor: imgUrl ? '#18181b' : 'var(--color-surface)',
                }}
              >
                {imgUrl && (
                  <img
                    src={imgUrl}
                    alt={card.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                )}
                {imgUrl && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.08) 60%)',
                    }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    left: '1.5rem',
                    bottom: '1.35rem',
                    right: '1.5rem',
                    color: imgUrl ? '#ffffff' : 'var(--color-text)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 0.3rem',
                      fontSize: 'var(--text-2xl)',
                      fontWeight: 600,
                      color: imgUrl ? '#ffffff' : 'var(--color-text)',
                    }}
                  >
                    {card.title}
                  </h3>
                  <span
                    style={{
                      fontSize: 'var(--text-xs)',
                      letterSpacing: '0.16em',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                      opacity: 0.9,
                    }}
                  >
                    {card.ctaLabel || 'VER SERIE →'}
                  </span>
                </div>
              </div>
            )

            if (hasTag) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('qs:filter-works', { detail: { tag: card.filterTag!.trim() } })
                    )
                  }}
                  style={{
                    border: 'none',
                    padding: 0,
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: 'inherit',
                  }}
                >
                  {inner}
                </button>
              )
            }

            return (
              <a
                key={idx}
                href={targetHref ?? '#artworks'}
                style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
              >
                {inner}
              </a>
            )
          })}
        </div>
      </ContentWrapper>
    </section>
  )
}
