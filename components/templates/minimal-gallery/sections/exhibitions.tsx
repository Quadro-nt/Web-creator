import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import { ContentWrapper } from '@/components/ContentWrapper'
import { sanitizeExternalUrl } from '@/components/templates/shared/template-helpers'

type Exhibition = {
  title: string
  year: number | string
  place: string
  kind?: string
  url?: string
}

type Props = {
  section: SectionConfig
  config?: SiteConfig
}

export default function Exhibitions({ section, config }: Props) {
  const heading = (section.content.heading as string) ?? ''
  const exhibitions = Array.isArray(section.content.exhibitions)
    ? (section.content.exhibitions as Exhibition[])
    : []
  const width = config?.sizes.contentWidth ?? 'mid'

  if (section.variant === 'cards') {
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
          {heading && <h2 style={{ fontFamily: 'var(--qs-font-heading)', margin: '0 0 2rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
          <div className="qs-grid-responsive" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem' }}>
            {exhibitions.map((exhibition, i) => {
              const safeUrl = sanitizeExternalUrl(exhibition.url)
              return (
                <div key={i} style={{ border: '1px solid var(--qs-border)', borderRadius: 'var(--radius-card)', padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span style={{ fontSize: 'var(--text-xs)', opacity: 0.65, letterSpacing: '0.1em' }}>
                      {exhibition.year}
                    </span>
                    {exhibition.kind && (
                      <span style={{ fontSize: '0.68rem', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>
                        {exhibition.kind}
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: '0.2rem 0 0.1rem', fontWeight: 500, fontSize: 'var(--text-lg)' }}>
                    {exhibition.title}
                  </h3>
                  <p style={{ margin: 0, opacity: 0.72, fontSize: 'var(--text-sm)' }}>{exhibition.place}</p>
                  {safeUrl && (
                    <a href={safeUrl} target="_blank" rel="noopener noreferrer" style={{ marginTop: 'auto', paddingTop: '0.45rem', fontSize: 'var(--text-xs)', color: 'var(--color-accent)', textDecoration: 'none' }}>
                      Ver referencia ↗
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        </ContentWrapper>
      </section>
    )
  }

  if (section.variant === 'timeline') {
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
            {heading && <h2 style={{ fontFamily: 'var(--qs-font-heading)', margin: '0 0 2rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
            <div style={{ position: 'relative', paddingLeft: '2rem' }}>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: '1px',
                  backgroundColor: 'var(--color-accent)',
                  opacity: 0.35,
                }}
              />
              {exhibitions.map((exhibition, i) => (
                <div key={i} style={{ position: 'relative', marginBottom: '2.1rem' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '-2.25rem',
                      top: '0.4rem',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--color-accent)',
                    }}
                  />
                  <span style={{ fontSize: 'var(--text-xs)', opacity: 0.68, letterSpacing: '0.1em' }}>
                    {exhibition.year}
                    {exhibition.kind ? ` · ${exhibition.kind}` : ''}
                  </span>
                  <h3 style={{ margin: '0.25rem 0 0.1rem', fontWeight: 400, fontSize: 'var(--text-lg)' }}>
                    {exhibition.title}
                  </h3>
                  <p style={{ margin: 0, opacity: 0.68, fontSize: 'var(--text-sm)' }}>{exhibition.place}</p>
                </div>
              ))}
            </div>
          </div>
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
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          {heading && <h2 style={{ fontFamily: 'var(--qs-font-heading)', margin: '0 0 1.5rem', fontSize: 'var(--text-2xl)', fontWeight: 400 }}>{heading}</h2>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {exhibitions.map((exhibition, i) => {
              const safeUrl = sanitizeExternalUrl(exhibition.url)
              return (
                <li
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '1.5rem',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    padding: '1rem 0',
                    borderBottom: '1px solid var(--qs-border)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '1.35rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <span style={{ opacity: 0.62, fontSize: 'var(--text-sm)', minWidth: '3.2rem' }}>
                      {exhibition.year}
                    </span>
                    <div>
                      <span style={{ fontWeight: 500 }}>{exhibition.title}</span>
                      {exhibition.place && (
                        <span style={{ opacity: 0.68, marginLeft: '0.65rem', fontSize: 'var(--text-sm)' }}>
                          {exhibition.place}
                        </span>
                      )}
                      {exhibition.kind && (
                        <span style={{ marginLeft: '0.65rem', fontSize: '0.7rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>
                          {exhibition.kind}
                        </span>
                      )}
                    </div>
                  </div>
                  {safeUrl && (
                    <a href={safeUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-accent)', textDecoration: 'none' }}>
                      Ver ↗
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </ContentWrapper>
    </section>
  )
}
