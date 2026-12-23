import Image from 'next/image'
import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import { Button } from '@/components/Button'
import { ContentWrapper } from '@/components/ContentWrapper'
import { sanitizeExternalUrl, sanitizeHref } from '@/components/templates/shared/template-helpers'

type Props = {
  section: SectionConfig
  config: SiteConfig
  fallbackImageUrl?: string
}

export default function Cover({ section, config, fallbackImageUrl }: Props) {
  const headline = (section.content.headline as string)?.trim() || config.identity.siteTitle
  const subtitle = (section.content.subtitle as string)?.trim() || ''
  const eyebrow = (section.content.eyebrow as string)?.trim() || ''
  const ctaText = (section.content.ctaText as string)?.trim() || ''
  const ctaHref = sanitizeHref(section.content.ctaHref) ?? '#artworks'
  const coverImageUrl =
    sanitizeExternalUrl(section.content.imageUrl) ??
    config.identity.coverImageUrl ??
    sanitizeExternalUrl(fallbackImageUrl)

  const ctaButton = ctaText ? (
    <div style={{ marginTop: '1.75rem' }}>
      <Button shape={config.button.shape} style={config.button.style} href={ctaHref}>
        {ctaText}
      </Button>
    </div>
  ) : null

  // Architectural typographic threshold when minimal OR when fullscreen/centered has no image yet
  if (section.variant === 'minimal' || (!coverImageUrl && section.variant !== 'split')) {
    return (
      <div
        className="qs-section-pad"
        style={{
          padding: '6.5rem 2rem 5rem',
          textAlign: 'center',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          borderBottom: '1px solid var(--qs-border)',
        }}
      >
        <ContentWrapper width={config.sizes.contentWidth}>
          {eyebrow && (
            <span
              style={{
                display: 'block',
                fontSize: 'var(--text-xs)',
                letterSpacing: '0.24em',
                textTransform: 'uppercase',
                opacity: 0.62,
                marginBottom: '1.1rem',
              }}
            >
              {eyebrow}
            </span>
          )}
          <h1
            style={{
              fontFamily: 'var(--qs-font-heading)',
              fontSize: 'clamp(2.25rem, 5vw, 4rem)',
              fontWeight: 300,
              letterSpacing: '0.04em',
              lineHeight: 1.08,
              margin: 0,
            }}
          >
            {headline}
          </h1>
          {subtitle && (
            <p
              style={{
                margin: '1.15rem auto 0',
                maxWidth: '600px',
                opacity: 0.76,
                fontSize: 'var(--text-lg)',
                lineHeight: 1.6,
              }}
            >
              {subtitle}
            </p>
          )}
          {ctaButton}
        </ContentWrapper>
      </div>
    )
  }

  if (section.variant === 'split') {
    return (
      <div
        className="qs-section-pad"
        style={{
          padding: '3.5rem 2rem',
          backgroundColor: 'var(--color-bg)',
          color: 'var(--color-text)',
          borderBottom: '1px solid var(--qs-border)',
        }}
      >
        <ContentWrapper width={config.sizes.contentWidth}>
          <div
            className="qs-split-responsive"
            style={{
              display: 'grid',
              gridTemplateColumns: coverImageUrl ? '1fr 1.05fr' : '1fr',
              gap: '3.5rem',
              minHeight: coverImageUrl ? '62vh' : '40vh',
              alignItems: 'center',
            }}
          >
            <div>
              {eyebrow && (
                <span
                  style={{
                    display: 'block',
                    fontSize: 'var(--text-xs)',
                    letterSpacing: '0.22em',
                    textTransform: 'uppercase',
                    opacity: 0.6,
                    marginBottom: '1rem',
                  }}
                >
                  {eyebrow}
                </span>
              )}
              <h1
                style={{
                  fontFamily: 'var(--qs-font-heading)',
                  fontSize: 'clamp(2.25rem, 4.8vw, 3.75rem)',
                  fontWeight: 300,
                  letterSpacing: '0.03em',
                  lineHeight: 1.08,
                  margin: 0,
                }}
              >
                {headline}
              </h1>
              {subtitle && (
                <p
                  style={{
                    margin: '1.1rem 0 0',
                    opacity: 0.78,
                    fontSize: 'var(--text-lg)',
                    lineHeight: 1.65,
                  }}
                >
                  {subtitle}
                </p>
              )}
              {ctaButton}
            </div>
            {coverImageUrl && (
              <div
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  aspectRatio: '4/5',
                  maxHeight: '72vh',
                  borderRadius: 'var(--radius-media)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                <Image
                  src={coverImageUrl}
                  alt={headline}
                  fill
                  unoptimized
                  style={{ objectFit: 'cover' }}
                />
              </div>
            )}
          </div>
        </ContentWrapper>
      </div>
    )
  }

  if (section.variant === 'full-screen' || section.variant === 'fullscreen') {
    return (
      <div
        style={{
          position: 'relative',
          minHeight: '78vh',
          display: 'flex',
          alignItems: 'flex-end',
          backgroundColor: '#111111',
        }}
      >
        {coverImageUrl && (
          <>
            <Image
              src={coverImageUrl}
              alt={headline}
              fill
              unoptimized
              style={{ objectFit: 'cover', zIndex: 0 }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.14) 60%)',
                zIndex: 0,
              }}
            />
          </>
        )}
        <div
          className="qs-section-pad"
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            padding: '4rem 2rem',
            color: '#FFFFFF',
          }}
        >
          <ContentWrapper width={config.sizes.contentWidth}>
            <h1
              style={{
                fontFamily: 'var(--qs-font-heading)',
                fontSize: 'clamp(2.4rem, 5.5vw, 4.25rem)',
                fontWeight: 300,
                letterSpacing: '0.05em',
                lineHeight: 1.06,
                margin: 0,
                color: '#FFFFFF',
              }}
            >
              {headline}
            </h1>
            {subtitle && (
              <p style={{ margin: '0.9rem 0 0', opacity: 0.9, fontSize: 'var(--text-lg)', color: '#FFFFFF' }}>
                {subtitle}
              </p>
            )}
            {ctaButton}
          </ContentWrapper>
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'relative',
        minHeight: '76vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        backgroundColor: '#111111',
      }}
    >
      {coverImageUrl && (
        <>
          <Image
            src={coverImageUrl}
            alt={headline}
            fill
            unoptimized
            style={{ objectFit: 'cover', zIndex: 0 }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.48)',
              zIndex: 1,
            }}
          />
        </>
      )}
      <div style={{ position: 'relative', zIndex: 2, color: '#FFFFFF', padding: '2.5rem 2rem' }}>
        <h1
          style={{
            fontFamily: 'var(--qs-font-heading)',
            fontSize: 'clamp(2.4rem, 5.5vw, 4.25rem)',
            fontWeight: 300,
            letterSpacing: '0.06em',
            margin: 0,
            color: '#FFFFFF',
          }}
        >
          {headline}
        </h1>
        {subtitle && (
          <p style={{ margin: '1rem auto 0', maxWidth: '580px', opacity: 0.92, fontSize: 'var(--text-lg)', color: '#FFFFFF' }}>
            {subtitle}
          </p>
        )}
        {ctaButton}
      </div>
    </div>
  )
}
