'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import type { SiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { buildWhatsappUrl } from './template-helpers'

type Props = {
  html: string
  css?: string
  title?: string
  config: SiteConfig
  works: Artwork[]
  artistSlug: string
  fullPage?: boolean
  minHeight?: number
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatWorkPrice(work: Artwork): string {
  if (work.sold) return 'Vendida'
  if (work.price === undefined) return 'Consultar'
  const prefix = work.currency === 'USD' ? 'USD' : 'S/'
  return `${prefix} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(work.price)}`
}

function renderPrebuiltWorksGrid(works: Artwork[], artistSlug: string, whatsappNumber: string): string {
  const visible = works.filter((w) => !w.hiddenFromWeb)
  if (visible.length === 0) {
    return '<div class="quadro-empty">Sincroniza tus obras desde Qatalog para poblar esta galería automáticamente.</div>'
  }
  return `<div class="quadro-works-grid">${visible
    .map((w) => {
      const href = `/sites/${encodeURIComponent(artistSlug)}/obras/${encodeURIComponent(w.slug)}`
      const wa =
        buildWhatsappUrl(
          whatsappNumber,
          `Hola, me interesa la obra "${w.title}" (${w.year}) vista en tu web.`
        ) ?? href
      return `<article class="quadro-work-card">
  <a href="${escapeHtml(href)}" target="_top" class="quadro-work-media">
    <img src="${escapeHtml(w.images[0] ?? '')}" alt="${escapeHtml(w.title)}" loading="lazy" />
  </a>
  <div class="quadro-work-meta">
    <div>
      <h3>${escapeHtml(w.title)}</h3>
      <p>${escapeHtml([w.medium, String(w.year), w.dimensions].filter(Boolean).join(' · '))}</p>
    </div>
    <div class="quadro-work-cta">
      <span>${escapeHtml(formatWorkPrice(w))}</span>
      ${!w.sold ? `<a href="${escapeHtml(wa)}" target="_blank" rel="noopener noreferrer" class="quadro-inquire-link">Consultar ↗</a>` : ''}
    </div>
  </div>
</article>`
    })
    .join('\n')}</div>`
}

export function buildCustomFrontSrcDoc(params: {
  html: string
  css?: string
  config: SiteConfig
  works: Artwork[]
  artistSlug: string
  frameChannelId: string
}): string {
  const visibleWorks = params.works.filter((w) => !w.hiddenFromWeb)
  const home = params.config.pages.find((p) => p.isHome) ?? params.config.pages[0]
  const bioSec = home?.sections.find((s) => s.type === 'bio')
  const exhSec = home?.sections.find((s) => s.type === 'exhibitions')
  const contactSec = home?.sections.find((s) => s.type === 'contact')
  const whatsappNumber = String(
    params.config.header?.whatsappNumber ??
      params.config.footer?.whatsapp ??
      contactSec?.content.whatsapp ??
      ''
  )
  const instagram = String(
    params.config.header?.instagramHandle ??
      params.config.footer?.instagram ??
      contactSec?.content.instagram ??
      ''
  )
  const whatsappUrl =
    buildWhatsappUrl(whatsappNumber, `Hola, te escribo desde tu sitio ${params.config.identity.siteTitle}.`) ??
    '#contacto'

  const seriesSet = new Set<string>()
  for (const w of visibleWorks) {
    if (w.series) seriesSet.add(w.series)
    for (const t of w.tags) if (t) seriesSet.add(t)
  }

  const runtimeData = {
    artistSlug: params.artistSlug,
    siteTitle: params.config.identity.siteTitle,
    bio: String(bioSec?.content.text ?? ''),
    location: String(bioSec?.content.location ?? ''),
    discipline: String(bioSec?.content.discipline ?? ''),
    exhibitions: Array.isArray(exhSec?.content.exhibitions) ? exhSec?.content.exhibitions : [],
    instagram,
    whatsappUrl,
    collections: Array.from(seriesSet),
    works: visibleWorks.map((w) => ({
      slug: w.slug,
      title: w.title,
      year: w.year,
      medium: w.medium,
      dimensions: w.dimensions,
      price: w.price ?? null,
      currency: w.currency,
      sold: w.sold,
      series: w.series ?? null,
      edition: w.edition ?? null,
      description: w.description ?? '',
      curatorialNote: w.curatorialNote ?? '',
      tags: w.tags,
      images: w.images,
      detailUrl: `/sites/${params.artistSlug}/obras/${w.slug}`,
      inquiryUrl:
        buildWhatsappUrl(
          whatsappNumber,
          `Hola, me interesa la obra "${w.title}" (${w.year}) de ${params.config.identity.siteTitle}.`
        ) ?? `/sites/${params.artistSlug}/obras/${w.slug}`,
    })),
  }

  const safeJson = JSON.stringify(runtimeData).replace(/</g, '\\u003c')
  const worksGridHtml = renderPrebuiltWorksGrid(visibleWorks, params.artistSlug, whatsappNumber)

  const interpolated = params.html
    .replace(/\{\{\s*siteTitle\s*\}\}/g, escapeHtml(params.config.identity.siteTitle))
    .replace(/\{\{\s*artistSlug\s*\}\}/g, escapeHtml(params.artistSlug))
    .replace(/\{\{\s*bio\s*\}\}/g, escapeHtml(runtimeData.bio))
    .replace(/\{\{\s*worksCount\s*\}\}/g, String(visibleWorks.length))
    .replace(/\{\{\s*whatsappUrl\s*\}\}/g, escapeHtml(whatsappUrl))
    .replace(/\{\{\s*worksGrid\s*\}\}/g, worksGridHtml)

  const baseStyles = `
    :root {
      --quadro-bg: ${params.config.styleTokens.background};
      --quadro-text: ${params.config.styleTokens.text};
      --quadro-accent: ${params.config.styleTokens.accent};
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--quadro-bg); color: var(--quadro-text); font-family: system-ui, -apple-system, sans-serif; }
    .quadro-works-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 2rem; }
    .quadro-work-card { display: flex; flex-direction: column; gap: 0.75rem; }
    .quadro-work-media { display: block; aspect-ratio: 4/5; background: rgba(128,128,128,0.08); overflow: hidden; text-decoration: none; }
    .quadro-work-media img { width: 100%; height: 100%; object-fit: contain; display: block; transition: transform 240ms ease; }
    .quadro-work-media:hover img { transform: scale(1.02); }
    .quadro-work-meta { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
    .quadro-work-meta h3 { margin: 0; font-size: 1rem; font-weight: 500; }
    .quadro-work-meta p { margin: 0.2rem 0 0; font-size: 0.8rem; opacity: 0.72; }
    .quadro-work-cta { text-align: right; font-size: 0.82rem; display: flex; flex-direction: column; gap: 0.2rem; }
    .quadro-inquire-link { color: var(--quadro-accent); text-decoration: none; font-weight: 600; }
    .quadro-empty { padding: 2.5rem; border: 1px dashed rgba(128,128,128,0.35); text-align: center; opacity: 0.75; }
    ${params.css ?? ''}
  `

  const bridgeScript = `
    <script>
      window.QUADRO_SITE = ${safeJson};
      (function() {
        var ch = ${JSON.stringify(params.frameChannelId)};
        function postHeight() {
          var h = Math.max(document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
          parent.postMessage({ type: 'quadro-custom-front-height', channel: ch, height: h }, '*');
        }
        window.addEventListener('load', postHeight);
        window.addEventListener('resize', postHeight);
        if (typeof ResizeObserver !== 'undefined') {
          new ResizeObserver(postHeight).observe(document.documentElement);
        }
        setTimeout(postHeight, 120);
      })();
    </script>
  `

  if (/<html[\s>]/i.test(interpolated)) {
    if (/<\/head>/i.test(interpolated)) {
      return interpolated.replace(
        /<\/head>/i,
        `<style>${baseStyles}</style>${bridgeScript}</head>`
      )
    }
    return `${bridgeScript}<style>${baseStyles}</style>${interpolated}`
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>${baseStyles}</style>
  ${bridgeScript}
</head>
<body>
  ${interpolated}
</body>
</html>`
}

export const STARTER_CUSTOM_FRONT_HTML = `<section style="max-width: 1180px; margin: 0 auto; padding: 4.5rem 2rem;">
  <header style="display: flex; justify-content: space-between; align-items: flex-end; gap: 2rem; flex-wrap: wrap; border-bottom: 1px solid rgba(128,128,128,0.22); padding-bottom: 2.5rem; margin-bottom: 3rem;">
    <div>
      <p style="margin: 0 0 0.6rem; font-size: 0.72rem; letter-spacing: 0.24em; text-transform: uppercase; opacity: 0.6;">Archivo &amp; Viewing Room · {{worksCount}} obras sincronizadas con Qatalog</p>
      <h1 style="margin: 0; font-family: Georgia, serif; font-size: clamp(2.4rem, 5vw, 4.2rem); font-weight: 400; line-height: 1.04;">{{siteTitle}}</h1>
    </div>
    <a href="{{whatsappUrl}}" target="_blank" rel="noopener noreferrer" style="padding: 0.75rem 1.4rem; border: 1px solid currentColor; text-decoration: none; color: inherit; font-size: 0.8rem; letter-spacing: 0.14em; text-transform: uppercase;">Consultar estudio ↗</a>
  </header>

  <p style="max-width: 680px; font-size: 1.05rem; line-height: 1.75; opacity: 0.84; margin: 0 0 3.5rem; white-space: pre-line;">{{bio}}</p>

  {{worksGrid}}
</section>`

export function buildClaudeFrontPrompt(config: SiteConfig, works: Artwork[], artistSlug: string): string {
  return `Diseña un sitio web de artista / viewing room de galería contemporánea en un solo documento HTML + CSS + JS vanilla para "${config.identity.siteTitle}" (${artistSlug}.quadro-nt.com).

IMPORTANTE: Tu HTML correrá conectado en vivo a Qatalog dentro de Quadro Sites. Tienes disponible automáticamente:
1) Objeto global \`window.QUADRO_SITE\` con:
   - \`siteTitle\`, \`artistSlug\`, \`bio\`, \`discipline\`, \`location\`, \`instagram\`, \`whatsappUrl\`, \`collections\` (array de series)
   - \`works\`: array en vivo desde Qatalog con \`{ slug, title, year, medium, dimensions, price, currency, sold, series, edition, description, curatorialNote, tags, images, detailUrl, inquiryUrl }\`
   - \`exhibitions\`: array con \`{ title, place, year, kind }\`
2) O etiquetas directas sin JS: \`{{siteTitle}}\`, \`{{bio}}\`, \`{{worksCount}}\`, \`{{whatsappUrl}}\` y \`{{worksGrid}}\`.

Requisitos de dirección de arte:
- Estética museográfica (referentes: Cargo Collective 3, David Zwirner Online Viewing Rooms, Pace Gallery, Readymag).
- Renderiza dinámicamente \`window.QUADRO_SITE.works\` con filtro por serie/disponibilidad, ficha técnica limpia, enlace a \`work.detailUrl\` (\`target="_top"\` para ver escala en sala) y botón de consulta a \`work.inquiryUrl\` (\`target="_blank"\`).
- Incluye sección de biografía curatorial extendida, cronología de exposiciones (\`window.QUADRO_SITE.exhibitions\`) y contacto directo.
- 100% responsive (desktop y móvil), accesible y sin dependencias pesadas.`
}

export default function CustomFrontRenderer({
  html,
  css,
  title,
  config,
  works,
  artistSlug,
  fullPage = false,
  minHeight = 420,
}: Props) {
  const reactId = useId()
  const channelId = `qcf-${reactId}`
  const [frameHeight, setFrameHeight] = useState<number>(fullPage ? 920 : minHeight)

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: string; channel?: string; height?: number } | null
      if (!data || data.type !== 'quadro-custom-front-height' || data.channel !== channelId) {
        return
      }
      if (typeof data.height === 'number' && Number.isFinite(data.height) && data.height > 80) {
        setFrameHeight(Math.min(25_000, Math.max(minHeight, Math.ceil(data.height) + 8)))
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [channelId, minHeight])

  const srcDoc = useMemo(
    () =>
      buildCustomFrontSrcDoc({
        html,
        css,
        config,
        works,
        artistSlug,
        frameChannelId: channelId,
      }),
    [artistSlug, channelId, config, css, html, works]
  )

  const iframeNode = (
    <iframe
      title={title || `${config.identity.siteTitle} — Front personalizado`}
      srcDoc={srcDoc}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{
        width: '100%',
        height: `${frameHeight}px`,
        minHeight: fullPage ? '100vh' : `${minHeight}px`,
        border: 'none',
        display: 'block',
        backgroundColor: config.styleTokens.background,
      }}
    />
  )

  if (!fullPage) {
    return iframeNode
  }

  return (
    <div
      className="qs-site-root"
      data-testid="custom-front-root"
      style={{
        backgroundColor: config.styleTokens.background,
        color: config.styleTokens.text,
        minHeight: '100vh',
      }}
    >
      <a href="#qs-main-content" className="qs-skip-link">
        Saltar al contenido principal
      </a>
      <main id="qs-main-content">{iframeNode}</main>
    </div>
  )
}
