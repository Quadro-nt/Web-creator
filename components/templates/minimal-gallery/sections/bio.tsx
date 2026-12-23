import Image from 'next/image'
import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import { ContentWrapper } from '@/components/ContentWrapper'
import { sanitizeExternalUrl, sanitizeHref } from '@/components/templates/shared/template-helpers'

type Props = {
  section: SectionConfig
  config?: SiteConfig
}

export default function Bio({ section, config }: Props) {
  const heading = (section.content.heading as string) ?? ''
  const text = (section.content.text as string) ?? ''
  const quote = (section.content.quote as string)?.trim() || ''
  const discipline = (section.content.discipline as string)?.trim() || ''
  const location = (section.content.location as string)?.trim() || ''
  const cvUrl = sanitizeHref(section.content.cvUrl)
  const cvLabel = (section.content.cvLabel as string)?.trim() || 'Descargar CV / Dossier ↗'
  const photoUrl = sanitizeExternalUrl(section.content.photoUrl) ?? ''
  const width = config?.sizes.contentWidth ?? 'mid'
  const metaLine = [discipline, location].filter(Boolean).join(' · ')

  const enrichmentFooter = (
    <>
      {quote && (
        <blockquote
          style={{
            margin: '1.75rem 0 0',
            paddingLeft: '1.25rem',
            borderLeft: '2px solid var(--color-accent)',
            fontFamily: 'var(--qs-font-heading)',
            fontSize: 'var(--text-lg)',
            fontStyle: 'italic',
            lineHeight: 1.55,
            opacity: 0.9,
          }}
        >
          “{quote}”
        </blockquote>
      )}
      {cvUrl && (
        <div style={{ marginTop: '1.5rem' }}>
          <a
            href={cvUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-block',
              padding: '0.55rem 1.15rem',
              border: '1px solid var(--qs-border)',
              borderRadius: 'var(--radius-card)',
              color: 'inherit',
              textDecoration: 'none',
              fontSize: 'var(--text-xs)',
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
            }}
          >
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
          padding: '4rem 2rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
        }}
      >
        <ContentWrapper width={width}>
          <div
            className="qs-split-responsive"
            style={{ display: 'grid', gridTemplateColumns: photoUrl ? '1fr 1.8fr' : '1fr', gap: '3.25rem', alignItems: 'start' }}
          >
            {photoUrl && (
              <div style={{ position: 'relative', aspectRatio: '3/4', overflow: 'hidden', borderRadius: 'var(--radius-media)' }}>
                <Image src={photoUrl} alt="Artista" fill unoptimized style={{ objectFit: 'cover' }} />
              </div>
            )}
            <div>
              {metaLine && (
                <p style={{ margin: '0 0 0.55rem', fontSize: 'var(--text-xs)', letterSpacing: '0.18em', textTransform: 'uppercase', opacity: 0.62 }}>
                  {metaLine}
                </p>
              )}
              {heading && <h2 style={{ fontFamily: 'var(--qs-font-heading)', margin: '0 0 1.15rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
              <p
                style={{
                  fontSize: 'var(--text-base)',
                  lineHeight: 1.82,
                  whiteSpace: 'pre-line',
                  margin: 0,
                  opacity: 0.86,
                }}
              >
                {text}
              </p>
              {enrichmentFooter}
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
          padding: '4rem 2rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          textAlign: 'center',
        }}
      >
        <ContentWrapper width={width}>
          <div style={{ maxWidth: '680px', margin: '0 auto' }}>
            {photoUrl && (
              <div style={{ position: 'relative', width: '140px', height: '140px', borderRadius: '9999px', overflow: 'hidden', margin: '0 auto 1.5rem' }}>
                <Image src={photoUrl} alt="Artista" fill unoptimized style={{ objectFit: 'cover' }} />
              </div>
            )}
            {metaLine && (
              <p style={{ margin: '0 0 0.55rem', fontSize: 'var(--text-xs)', letterSpacing: '0.18em', textTransform: 'uppercase', opacity: 0.62 }}>
                {metaLine}
              </p>
            )}
            {heading && <h2 style={{ margin: '0 0 1rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
            <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.86 }}>
              {text}
            </p>
            {enrichmentFooter}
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
          padding: '4rem 2rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
        }}
      >
        <ContentWrapper width={width}>
          {metaLine && (
            <p style={{ margin: '0 0 0.55rem', fontSize: 'var(--text-xs)', letterSpacing: '0.18em', textTransform: 'uppercase', opacity: 0.62 }}>
              {metaLine}
            </p>
          )}
          {heading && <h2 style={{ fontFamily: 'var(--qs-font-heading)', margin: '0 0 1.25rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
          {photoUrl && (
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', overflow: 'hidden', marginBottom: '1.75rem', borderRadius: 'var(--radius-media)' }}>
              <Image src={photoUrl} alt="Artista" fill unoptimized style={{ objectFit: 'cover' }} />
            </div>
          )}
          <p style={{ fontSize: 'var(--text-base)', lineHeight: 1.85, whiteSpace: 'pre-line', margin: 0, opacity: 0.86 }}>
            {text}
          </p>
          {enrichmentFooter}
        </ContentWrapper>
      </section>
    )
  }

  return (
    <section
      className="qs-section-pad"
      style={{
        padding: '4rem 2rem',
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-text)',
      }}
    >
      <ContentWrapper width={width}>
        <div style={{ maxWidth: '720px', margin: '0 auto' }}>
          {metaLine && (
            <p style={{ margin: '0 0 0.55rem', fontSize: 'var(--text-xs)', letterSpacing: '0.18em', textTransform: 'uppercase', opacity: 0.62 }}>
              {metaLine}
            </p>
          )}
          {heading && <h2 style={{ margin: '0 0 1rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
          <p
            style={{
              fontSize: 'var(--text-base)',
              lineHeight: 1.82,
              whiteSpace: 'pre-line',
              margin: 0,
              opacity: 0.86,
            }}
          >
            {text}
          </p>
          {enrichmentFooter}
        </div>
      </ContentWrapper>
    </section>
  )
}
