import Image from 'next/image'
import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import { ContentWrapper } from '@/components/ContentWrapper'
import { sanitizeExternalUrl, sanitizeHref } from '@/components/templates/shared/template-helpers'


type Props = {
  section: SectionConfig
  config?: SiteConfig
}

export default function Bio({ section, config }: Props) {
  const heading = (section.content.heading as string) || 'Sobre el artista'
  const text = (section.content.text as string) ?? ''
  const quote = (section.content.quote as string)?.trim() || ''
  const discipline = (section.content.discipline as string)?.trim() || ''
  const location = (section.content.location as string)?.trim() || ''
  const cvUrl = sanitizeHref(section.content.cvUrl)
  const cvLabel = (section.content.cvLabel as string)?.trim() || 'Descargar CV / Dossier ↗'
  const metaLine = [discipline, location].filter(Boolean).join(' · ')
  const photoUrl = sanitizeExternalUrl(section.content.photoUrl) ?? ''
  const width = config?.sizes.contentWidth ?? 'full'

  const extras = (
    <>
      {quote && (
        <blockquote style={{ margin: '1.75rem 0 0', paddingLeft: '1.25rem', borderLeft: '3px solid var(--color-accent)', fontFamily: 'var(--qs-font-heading)', fontSize: 'var(--text-xl)', fontStyle: 'italic', lineHeight: 1.5 }}>
          “{quote}”
        </blockquote>
      )}
      {cvUrl && (
        <div style={{ marginTop: '1.5rem' }}>
          <a href={cvUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', padding: '0.6rem 1.25rem', border: '1px solid var(--qs-border)', color: 'inherit', textDecoration: 'none', fontSize: 'var(--text-xs)', letterSpacing: '0.16em', textTransform: 'uppercase', fontWeight: 600 }}>
            {cvLabel}
          </a>
        </div>
      )}
    </>
  )

  if (section.variant === 'with-photo' || section.variant === 'split') {
    return (
      <section
        className="qs-section-pad"
        style={{
          padding: '6rem 5rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          borderTop: '1px solid var(--qs-border)',
        }}
      >
        <ContentWrapper width={width}>
          <div
            className="qs-split-responsive"
            style={{
              display: 'grid',
              gridTemplateColumns: photoUrl ? '1fr 2fr' : '1fr',
              gap: '4rem',
              alignItems: 'start',
            }}
          >
            {photoUrl && (
              <div style={{ position: 'relative', aspectRatio: '2/3', overflow: 'hidden' }}>
                <Image src={photoUrl} alt="Artista" fill unoptimized style={{ objectFit: 'cover' }} />
              </div>
            )}
            <div>
              <h2
                style={{
                  fontFamily: 'var(--qs-font-heading)',
                  fontSize: 'var(--text-3xl)',
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  margin: '0 0 2rem',
                  borderBottom: '2px solid var(--color-accent)',
                  paddingBottom: '0.75rem',
                  display: 'inline-block',
                }}
              >
                {heading}
              </h2>
              {metaLine && <p style={{ margin: '0 0 0.65rem', fontSize: 'var(--text-xs)', letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.6 }}>{metaLine}</p>}
              <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.85 }}>
                {text}
              </p>
              {extras}
            </div>
          </div>
        </ContentWrapper>
      </section>
    )
  }

  if (section.variant === 'centered') {
    return (
      <section
        className="qs-section-pad"
        style={{
          padding: '6rem 5rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          borderTop: '1px solid var(--qs-border)',
          textAlign: 'center',
        }}
      >
        <ContentWrapper width={width}>
          <div style={{ maxWidth: '720px', margin: '0 auto' }}>
            <h2 style={{ fontFamily: 'var(--qs-font-heading)', fontSize: 'var(--text-3xl)', fontWeight: 700, margin: '0 0 1.5rem' }}>{heading}</h2>
            <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.85 }}>
              {text}
            </p>
          </div>
        </ContentWrapper>
      </section>
    )
  }

  if (section.variant === 'stacked') {
    return (
      <section
        className="qs-section-pad"
        style={{
          padding: '6rem 5rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          borderTop: '1px solid var(--qs-border)',
        }}
      >
        <ContentWrapper width={width}>
          <h2 style={{ fontSize: 'var(--text-3xl)', fontWeight: 700, margin: '0 0 1.5rem' }}>{heading}</h2>
          {photoUrl && (
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', overflow: 'hidden', marginBottom: '2rem' }}>
              <Image src={photoUrl} alt="Artista" fill unoptimized style={{ objectFit: 'cover' }} />
            </div>
          )}
          <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.85 }}>
            {text}
          </p>
        </ContentWrapper>
      </section>
    )
  }

  return (
    <section
      className="qs-section-pad"
      style={{
        padding: '6rem 5rem',
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
        borderTop: '1px solid var(--qs-border)',
      }}
    >
      <ContentWrapper width={width}>
        <div className="qs-split-responsive" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '4rem' }}>
          <div>
            <h2 style={{ fontFamily: 'var(--qs-font-heading)', fontSize: 'var(--text-3xl)', fontWeight: 700, letterSpacing: '-0.02em', margin: 0, lineHeight: 1.05 }}>
              {heading}
            </h2>
            <div style={{ width: '40px', height: '3px', backgroundColor: 'var(--color-accent)', marginTop: '1.5rem' }} />
          </div>
          <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.85 }}>
            {text}
          </p>
        </div>
      </ContentWrapper>
    </section>
  )
}
