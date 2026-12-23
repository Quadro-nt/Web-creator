import { createUniqueSectionId } from '@/lib/schemas/section-id'
import {
  normalizeSiteConfig,
  SiteConfigSchema,
  type PageConfig,
  type SectionConfig,
  type SiteConfig,
} from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { runLLMArchitect } from './llm-providers'

export type ArchitectTurnResult = {
  newConfig: SiteConfig
  reply: string
  highlights: string[]
  mode: 'llm' | 'curatorial-engine'
  providerLabel: string
}

function summarizeWorksContext(works: Artwork[]) {
  const visible = works.filter((w) => !w.hiddenFromWeb)
  const mediums = Array.from(
    new Set(visible.map((w) => w.medium.trim()).filter(Boolean))
  ).slice(0, 4)
  const series = Array.from(
    new Set(
      visible
        .flatMap((w) => [w.series, ...w.tags])
        .map((s) => (s ?? '').trim())
        .filter(Boolean)
    )
  ).slice(0, 5)
  const years = visible.map((w) => w.year).filter((y) => y >= 1900 && y <= 2100)
  const minYear = years.length > 0 ? Math.min(...years) : new Date().getFullYear()
  const maxYear = years.length > 0 ? Math.max(...years) : new Date().getFullYear()

  return { visible, mediums, series, minYear, maxYear }
}

export function craftExtendedCuratorialBio(siteTitle: string, works: Artwork[]): {
  bioText: string
  quote: string
  discipline: string
} {
  const { visible, mediums, series, minYear, maxYear } = summarizeWorksContext(works)
  const mediumPhrase =
    mediums.length > 0
      ? mediums.join(', ').toLowerCase()
      : 'pintura, materia y soportes mixtos'
  const seriesPhrase =
    series.length > 0
      ? `articula cuerpos de obra como ${series.map((s) => `«${s}»`).join(', ')}`
      : 'desarrolla series cohesivas concebidas para dialogar con la arquitectura y la memoria íntima'
  const spanPhrase =
    visible.length > 1 && minYear !== maxYear
      ? `Entre ${minYear} y ${maxYear}, su producción reciente (${visible.length} piezas catalogadas)`
      : `Su producción reciente`
  const sampleTitles = visible.slice(0, 3).map((w) => `«${w.title}» (${w.year})`)

  const p1 = `${siteTitle} desarrolla una práctica visual centrada en ${mediumPhrase}, investigando la tensión entre gesto, superficie, silencio espacial y percepción física de la escala.`
  const p2 = `${spanPhrase} ${seriesPhrase}.${sampleTitles.length > 0 ? ` Piezas clave como ${sampleTitles.join(', ')} evidencian una atención rigurosa a la materialidad y a la huella del proceso en el taller.` : ''}`
  const p3 = `Su trabajo forma parte de colecciones privadas y proyectos espaciales contemporáneos. El estudio mantiene archivo abierto para curadores, arquitectos y coleccionistas mediante visita acordada o consulta directa.`

  const discipline = mediums[0] ? mediums[0].slice(0, 60) : 'Artes visuales contemporáneas'
  const quote =
    'Cada obra propone una pausa física: un territorio donde la materia y la luz sostienen lo que el lenguaje cotidiano deja fuera.'

  return {
    bioText: `${p1}\n\n${p2}\n\n${p3}`,
    quote,
    discipline,
  }
}

export function buildBespokeCargoFrontHtml(params: {
  siteTitle: string
  dark?: boolean
}): { html: string; css: string } {
  const bg = params.dark ? '#0B0B0C' : '#FAFAF8'
  const fg = params.dark ? '#F4F3EF' : '#111111'
  const muted = params.dark ? 'rgba(244,243,239,0.64)' : 'rgba(17,17,17,0.62)'
  const line = params.dark ? 'rgba(244,243,239,0.16)' : 'rgba(17,17,17,0.14)'

  const css = `
    :root { --c-bg: ${bg}; --c-fg: ${fg}; --c-muted: ${muted}; --c-line: ${line}; }
    body { background: var(--c-bg) !important; color: var(--c-fg) !important; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
    .vr-shell { max-width: 1320px; margin: 0 auto; padding: 2.5rem clamp(1.25rem, 4vw, 3.5rem) 5rem; }
    .vr-top { display: flex; justify-content: space-between; align-items: baseline; gap: 1.5rem; flex-wrap: wrap; padding-bottom: 1.5rem; border-bottom: 1px solid var(--c-line); }
    .vr-brand { font-family: Georgia, 'Times New Roman', serif; font-size: clamp(1.6rem, 3vw, 2.4rem); font-weight: 400; letter-spacing: -0.02em; margin: 0; }
    .vr-nav { display: flex; gap: 1.5rem; font-size: 0.78rem; letter-spacing: 0.16em; text-transform: uppercase; }
    .vr-nav a { color: var(--c-fg); text-decoration: none; opacity: 0.78; }
    .vr-nav a:hover { opacity: 1; }
    .vr-hero { padding: clamp(3rem, 7vw, 6rem) 0; border-bottom: 1px solid var(--c-line); display: grid; grid-template-columns: 1.25fr 1fr; gap: 3rem; align-items: end; }
    .vr-eyebrow { font-size: 0.72rem; letter-spacing: 0.22em; text-transform: uppercase; color: var(--c-muted); margin: 0 0 1rem; }
    .vr-headline { font-family: Georgia, serif; font-size: clamp(2.5rem, 6vw, 5.2rem); font-weight: 400; line-height: 0.98; letter-spacing: -0.025em; margin: 0; }
    .vr-lead { font-size: 1rem; line-height: 1.75; color: var(--c-muted); margin: 0; white-space: pre-line; }
    .vr-filters { display: flex; gap: 0.5rem; flex-wrap: wrap; padding: 2rem 0 1.5rem; }
    .vr-pill { background: transparent; color: var(--c-fg); border: 1px solid var(--c-line); padding: 0.42rem 0.9rem; font-size: 0.74rem; letter-spacing: 0.12em; text-transform: uppercase; cursor: pointer; }
    .vr-pill[data-active="true"] { background: var(--c-fg); color: var(--c-bg); border-color: var(--c-fg); }
    .vr-wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 3rem 2.25rem; padding: 1rem 0 4rem; }
    .vr-piece { display: flex; flex-direction: column; gap: 0.85rem; }
    .vr-frame { aspect-ratio: 4/5; background: rgba(128,128,128,0.06); display: flex; align-items: center; justify-content: center; padding: 1.1rem; text-decoration: none; overflow: hidden; }
    .vr-frame img { width: 100%; height: 100%; object-fit: contain; transition: transform 320ms ease; }
    .vr-frame:hover img { transform: scale(1.025); }
    .vr-placard { display: flex; justify-content: space-between; gap: 1rem; align-items: baseline; border-top: 1px solid var(--c-line); padding-top: 0.65rem; }
    .vr-placard h3 { margin: 0; font-family: Georgia, serif; font-size: 1.05rem; font-weight: 400; font-style: italic; }
    .vr-placard p { margin: 0.2rem 0 0; font-size: 0.78rem; color: var(--c-muted); }
    .vr-inquire { font-size: 0.74rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--c-fg); text-decoration: none; border-bottom: 1px solid var(--c-fg); padding-bottom: 2px; white-space: nowrap; }
    .vr-split { display: grid; grid-template-columns: 1fr 2fr; gap: 3rem; padding: 4rem 0; border-top: 1px solid var(--c-line); }
    .vr-cv-list { list-style: none; margin: 0; padding: 0; }
    .vr-cv-list li { display: grid; grid-template-columns: 4.5rem 1fr; gap: 1.5rem; padding: 0.85rem 0; border-bottom: 1px solid var(--c-line); font-size: 0.92rem; }
    @media (max-width: 780px) { .vr-hero, .vr-split { grid-template-columns: 1fr; gap: 1.75rem; } }
  `

  const html = `<div class="vr-shell">
  <header class="vr-top">
    <p class="vr-brand">{{siteTitle}}</p>
    <nav class="vr-nav">
      <a href="#obras">Viewing Room ({{worksCount}})</a>
      <a href="#ensayo">Biografía</a>
      <a href="#trayectoria">Exposiciones</a>
      <a href="{{whatsappUrl}}" target="_blank" rel="noopener noreferrer">Estudio ↗</a>
    </nav>
  </header>

  <section class="vr-hero">
    <div>
      <p class="vr-eyebrow" id="vr-meta">Viewing Room &amp; Archivo Conectado a Qatalog</p>
      <h1 class="vr-headline">{{siteTitle}}</h1>
    </div>
    <p class="vr-lead" id="vr-short-bio">{{bio}}</p>
  </section>

  <section id="obras">
    <div class="vr-filters" id="vr-filters"></div>
    <div class="vr-wall" id="vr-wall">{{worksGrid}}</div>
  </section>

  <section id="ensayo" class="vr-split">
    <div>
      <p class="vr-eyebrow">Ensayo biográfico</p>
      <h2 style="margin:0;font-family:Georgia,serif;font-weight:400;font-size:1.8rem;">Práctica y taller</h2>
    </div>
    <div class="vr-lead" id="vr-full-bio">{{bio}}</div>
  </section>

  <section id="trayectoria" class="vr-split">
    <div>
      <p class="vr-eyebrow">Curriculum Vitae</p>
      <h2 style="margin:0;font-family:Georgia,serif;font-weight:400;font-size:1.8rem;">Exposiciones</h2>
    </div>
    <ul class="vr-cv-list" id="vr-cv"></ul>
  </section>
</div>
<script>
(function() {
  var data = window.QUADRO_SITE;
  if (!data) return;
  var metaEl = document.getElementById('vr-meta');
  if (metaEl && (data.discipline || data.location)) {
    metaEl.textContent = [data.discipline, data.location].filter(Boolean).join(' · ');
  }
  var wall = document.getElementById('vr-wall');
  var filters = document.getElementById('vr-filters');
  var activeFilter = 'ALL';

  function formatPrice(w) {
    if (w.sold) return 'Colección privada (Vendida)';
    if (!w.price) return 'Precio bajo consulta';
    return (w.currency === 'USD' ? 'USD ' : 'S/ ') + Number(w.price).toLocaleString('en-US');
  }

  function renderWorks() {
    if (!wall || !Array.isArray(data.works) || data.works.length === 0) return;
    var list = data.works.filter(function(w) {
      if (activeFilter === 'AVAILABLE') return !w.sold;
      if (activeFilter === 'ALL') return true;
      return w.series === activeFilter || (w.tags || []).indexOf(activeFilter) >= 0;
    });
    wall.innerHTML = '';
    list.forEach(function(w) {
      var art = document.createElement('article');
      art.className = 'vr-piece';
      var link = document.createElement('a');
      link.className = 'vr-frame';
      link.href = w.detailUrl;
      link.target = '_top';
      var img = document.createElement('img');
      img.src = (w.images && w.images[0]) || '';
      img.alt = w.title;
      img.loading = 'lazy';
      link.appendChild(img);

      var placard = document.createElement('div');
      placard.className = 'vr-placard';
      var left = document.createElement('div');
      var h3 = document.createElement('h3');
      h3.textContent = w.title;
      var p = document.createElement('p');
      p.textContent = [w.medium, w.year, w.dimensions].filter(Boolean).join(' · ') + ' — ' + formatPrice(w);
      left.appendChild(h3);
      left.appendChild(p);
      placard.appendChild(left);

      if (!w.sold && w.inquiryUrl) {
        var cta = document.createElement('a');
        cta.className = 'vr-inquire';
        cta.href = w.inquiryUrl;
        cta.target = '_blank';
        cta.rel = 'noopener noreferrer';
        cta.textContent = 'Consultar ↗';
        placard.appendChild(cta);
      }
      art.appendChild(link);
      art.appendChild(placard);
      wall.appendChild(art);
    });
  }

  if (filters && Array.isArray(data.works) && data.works.length > 0) {
    var options = [{ id: 'ALL', label: 'Todas (' + data.works.length + ')' }, { id: 'AVAILABLE', label: 'Disponibles' }];
    (data.collections || []).slice(0, 6).forEach(function(c) { options.push({ id: c, label: c }); });
    function renderPills() {
      filters.innerHTML = '';
      options.forEach(function(opt) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vr-pill';
        btn.dataset.active = String(activeFilter === opt.id);
        btn.textContent = opt.label;
        btn.onclick = function() { activeFilter = opt.id; renderPills(); renderWorks(); };
        filters.appendChild(btn);
      });
    }
    renderPills();
    renderWorks();
  }

  var cv = document.getElementById('vr-cv');
  if (cv) {
    var exhs = Array.isArray(data.exhibitions) && data.exhibitions.length > 0
      ? data.exhibitions
      : [{ year: new Date().getFullYear(), title: 'Archivo abierto y visitas de estudio', place: data.location || 'Estudio del artista', kind: 'Actual' }];
    exhs.forEach(function(e) {
      var li = document.createElement('li');
      var y = document.createElement('span');
      y.style.opacity = '0.6';
      y.textContent = String(e.year || '');
      var d = document.createElement('div');
      d.textContent = [e.title, e.place, e.kind].filter(Boolean).join(' · ');
      li.appendChild(y);
      li.appendChild(d);
      cv.appendChild(li);
    });
  }
})();
</script>`

  return { html, css }
}

/**
 * Conversational AI Web & Front Architect:
 * Builds a complete artist website from scratch, expands curatorial biography, adds exhibitions
 * and viewing-room sections, or generates a bespoke Cargo/Viewing-Room HTML front connected to Qatalog.
 */
export async function architectSiteFromPrompt(params: {
  currentConfig: SiteConfig
  prompt: string
  works: Artwork[]
  selectedSectionId?: string
}): Promise<ArchitectTurnResult> {
  const rawPrompt = params.prompt.trim()
  const lower = rawPrompt.toLowerCase()
  const next = JSON.parse(JSON.stringify(params.currentConfig)) as SiteConfig
  const home = next.pages.find((p) => p.isHome) ?? next.pages[0]
  const highlights: string[] = []
  const { visible, series } = summarizeWorksContext(params.works)
  const siteTitle = next.identity.siteTitle || 'Estudio de Arte'

  // 1) Requesting a bespoke custom HTML front from scratch (or returning to visual sections)
  if (
    lower.includes('volver al editor visual') ||
    lower.includes('desactivar front html') ||
    lower.includes('usar bloques visuales')
  ) {
    if (next.customFront) {
      next.customFront.enabled = false
    }
    highlights.push('Front HTML personalizado desactivado (secciones visuales restauradas)')
    return {
      newConfig: SiteConfigSchema.parse(next),
      reply:
        'Volvimos al modo de secciones visuales del estudio. Tu código HTML sigue guardado por si deseas reactivarlo en cualquier momento.',
      highlights,
      mode: 'curatorial-engine',
      providerLabel: 'Motor curatorial',
    }
  }

  // 2) Try real LLM FIRST (Gemini / Claude / OpenAI) whenever any API key is configured
  try {
    const llmResult = await runLLMArchitect({
      currentConfig: next,
      prompt: rawPrompt,
      works: params.works,
      selectedSectionId: params.selectedSectionId,
    })
    if (llmResult) {
      return {
        newConfig: llmResult.newConfig,
        reply: llmResult.reply,
        highlights: llmResult.highlights,
        mode: 'llm',
        providerLabel: llmResult.providerLabel,
      }
    }
  } catch {
    // Fall through cleanly to the deterministic Curatorial Engine so the artist is never blocked
  }

  if (
    lower.includes('front html') ||
    lower.includes('propio front') ||
    lower.includes('html desde cero') ||
    lower.includes('estilo cargo') ||
    lower.includes('codigo html') ||
    lower.includes('código html')
  ) {
    const wantsDarkFront =
      (lower.includes('oscur') || lower.includes('nocturn') || lower.includes('berlín') || lower.includes('berlin')) &&
      !lower.includes('blanco y negro')
    const bioDraft = craftExtendedCuratorialBio(siteTitle, params.works)
    const bioSec = home?.sections.find((s) => s.type === 'bio')
    if (bioSec && !String(bioSec.content.text ?? '').trim()) {
      bioSec.content.text = bioDraft.bioText
      bioSec.content.discipline = bioDraft.discipline
    }
    const generated = buildBespokeCargoFrontHtml({ siteTitle, dark: wantsDarkFront })
    next.customFront = {
      enabled: true,
      title: `${siteTitle} — Viewing Room`,
      html: generated.html,
      css: generated.css,
    }
    if (wantsDarkFront) {
      next.styleTokens.background = '#0B0B0C'
      next.styleTokens.text = '#F4F3EF'
    } else {
      next.styleTokens.background = '#FAFAF8'
      next.styleTokens.text = '#111111'
    }
    highlights.push('Front HTML/CSS Viewing Room generado desde cero')
    highlights.push(`Conectado en vivo a tus ${visible.length} obras de Qatalog (window.QUADRO_SITE)`)
    highlights.push('Filtros dinámicos por serie, ensayo biográfico y CV incluidos')
    return {
      newConfig: SiteConfigSchema.parse(next),
      reply:
        'Armé un Front HTML/CSS completo estilo Cargo / Viewing Room conectado en vivo a tus obras de Qatalog. Puedes previsualizarlo, aplicarlo en un clic o editar su código libremente en la pestaña Diseño.',
      highlights,
      mode: 'curatorial-engine',
      providerLabel: 'Motor curatorial',
    }
  }

  const isFullBlueprintRequest =
    lower.includes('desde cero') ||
    lower.includes('desde 0') ||
    lower.includes('arma mi web') ||
    lower.includes('ármame') ||
    lower.includes('armame') ||
    lower.includes('completa') ||
    lower.includes('viewing room')

  // 3) Deterministic Curatorial & Layout Architect Engine (smart fallback when no LLM API key is set)
  const wantsMonochrome =
    lower.includes('blanco y negro') ||
    lower.includes('blanco & negro') ||
    lower.includes('b&n') ||
    lower.includes('monocrom')

  const wantsMinimal =
    wantsMonochrome ||
    lower.includes('minimal') ||
    lower.includes('blanca') ||
    lower.includes('blanco') ||
    lower.includes('nueva york') ||
    lower.includes('zwirner') ||
    lower.includes('galería limpia')

  const wantsEditorial =
    !wantsMonochrome &&
    (lower.includes('editorial') ||
      lower.includes('revista') ||
      lower.includes('ensayo') ||
      lower.includes('cálid') ||
      lower.includes('calid'))

  const wantsDark =
    !wantsMonochrome &&
    (lower.includes('oscur') ||
      lower.includes('nocturn') ||
      lower.includes('inmersiv') ||
      lower.includes('fondo negro') ||
      lower.includes('tema negro') ||
      lower.includes('modo negro') ||
      lower.includes('dark') ||
      lower.includes('berlín') ||
      lower.includes('berlin'))

  const wantsSeparateTabs =
    lower.includes('pestaña') ||
    lower.includes('pestana') ||
    lower.includes('página') ||
    lower.includes('pagina') ||
    lower.includes('a parte') ||
    lower.includes('aparte') ||
    lower.includes('secciones aparte') ||
    lower.includes('en el menú') ||
    lower.includes('en el menu')

  const wantsBigPhotoHero =
    lower.includes('foto grande') ||
    lower.includes('imagen grande') ||
    lower.includes('portada grande') ||
    lower.includes('hero grande') ||
    lower.includes('a pantalla completa') ||
    (lower.includes('portada') && (lower.includes('imagen') || lower.includes('foto') || lower.includes('nombre')))

  const wantsDirectWorksOnHome =
    lower.includes('debajo directamente mis obras') ||
    lower.includes('debajo mis obras') ||
    lower.includes('directamente mis obras') ||
    lower.includes('directo las obras') ||
    lower.includes('directo mis obras') ||
    lower.includes('luego las obras') ||
    lower.includes('luego mis obras') ||
    ((lower.includes('en el inicio') || lower.includes('portada')) && lower.includes('obras'))

  const wantsFutureProjects =
    lower.includes('futuros') ||
    lower.includes('futuras') ||
    lower.includes('próximos') ||
    lower.includes('proximos') ||
    (wantsSeparateTabs && lower.includes('proyecto'))

  if (wantsMonochrome || wantsMinimal) {
    next.template = 'minimal-gallery'
    next.styleTokens.background = '#FFFFFF'
    next.styleTokens.text = '#0A0A0A'
    next.styleTokens.accent = wantsMonochrome ? '#111111' : '#58585F'
    next.styleTokens.fontPair = 'dm-serif-inter'
    next.styleTokens.spacing = 'spacious'
    next.styleTokens.artworkTreatment = 'margin'
    next.styleTokens.borderRadius = 'none'
    next.styleTokens.cardBorder = false
    next.button = {
      ...next.button,
      shape: 'square',
      style: 'outlined',
    }
    if (next.announcementBar) {
      next.announcementBar = { ...next.announcementBar, enabled: false }
    }
    next.header = {
      ...next.header,
      layout: 'left',
      backgroundColor: '#FFFFFF',
      textColor: '#0A0A0A',
      transparentOverCover: false,
      showSearchIcon: false,
      uppercaseLinks: true,
    }
    next.footer = {
      ...(next.footer ?? { enabled: true }),
      enabled: true,
      backgroundColor: '#FFFFFF',
      textColor: '#0A0A0A',
    }
    highlights.push(
      wantsMonochrome
        ? 'Estética minimalista estricta en blanco y negro (barra de anuncios apagada y encabezado limpio)'
        : 'Galería Blanca Minimalista estilo Viewing Room contemporáneo'
    )
  } else if (wantsDark) {
    next.template = 'immersive'
    next.styleTokens.background = '#0E0E10'
    next.styleTokens.text = '#F4F3EF'
    next.styleTokens.accent = '#D4A373'
    next.styleTokens.fontPair = 'cormorant-jost'
    next.styleTokens.artworkTreatment = 'bleed'
    if (next.announcementBar) {
      next.announcementBar = { ...next.announcementBar, enabled: false }
    }
    next.header = {
      ...next.header,
      layout: 'left',
      backgroundColor: '#0E0E10',
      textColor: '#F4F3EF',
    }
    next.footer = {
      ...(next.footer ?? { enabled: true }),
      enabled: true,
      backgroundColor: '#0E0E10',
      textColor: '#F4F3EF',
    }
    highlights.push('Atmósfera oscura inmersiva (Viewing Room nocturno)')
  } else if (wantsEditorial) {
    next.template = 'editorial'
    next.styleTokens.background = '#FFFFFF'
    next.styleTokens.text = '#141210'
    next.styleTokens.accent = '#7A4E65'
    next.styleTokens.fontPair = 'playfair-raleway'
    next.styleTokens.spacing = 'spacious'
    next.styleTokens.artworkTreatment = 'frame'
    highlights.push('Arquitectura Editorial con tipografía serif de publicación')
  } else if (isFullBlueprintRequest) {
    next.template = 'minimal-gallery'
    next.styleTokens.background = '#FFFFFF'
    next.styleTokens.text = '#111111'
    next.styleTokens.accent = '#58585F'
    next.styleTokens.fontPair = 'dm-serif-inter'
    next.styleTokens.spacing = 'spacious'
    next.styleTokens.artworkTreatment = 'margin'
    highlights.push('Galería Blanca Minimalista estilo Viewing Room contemporáneo')
  }

  function upsertNavPage(pageSpec: PageConfig, targetPages: PageConfig[]) {
    const idx = targetPages.findIndex((p) => p.slug === pageSpec.slug)
    if (idx >= 0) {
      targetPages[idx] = { ...targetPages[idx], ...pageSpec, isHome: false, showInNav: true }
    } else {
      targetPages.push({ ...pageSpec, isHome: false, showInNav: true })
    }
    next.navigation = { ...next.navigation, type: 'top' }
  }

  if ((wantsSeparateTabs || wantsBigPhotoHero || wantsDirectWorksOnHome) && home) {
    if (next.customFront) next.customFront.enabled = false
    const { bioText, quote, discipline } = craftExtendedCuratorialBio(siteTitle, params.works)
    const heroImg = next.identity.coverImageUrl || visible[0]?.images[0]
    if (heroImg && !next.identity.coverImageUrl) {
      next.identity.coverImageUrl = heroImg
    }

    if (wantsBigPhotoHero || wantsDirectWorksOnHome) {
      home.navLabel = 'Inicio'
      home.showInNav = true
      home.sections = [
        {
          id: 'cover',
          type: 'cover',
          variant: 'full-bleed',
          visible: true,
          content: {
            eyebrow: '',
            headline: siteTitle,
            subtitle: '',
            ctaText: '',
            ctaHref: '#artworks',
            ...(heroImg ? { imageUrl: heroImg } : {}),
          },
        },
        {
          id: 'artworks',
          type: 'artworks',
          variant: 'grid',
          visible: true,
          content: {
            title: 'Obras',
            subtitle: '',
            enableFilters: visible.length >= 4,
            enableSearch: visible.length >= 8,
            showSold: true,
            showPrices: !lower.includes('sin precio') && !lower.includes('ocultar precio'),
          },
        },
      ]
      highlights.push('Portada limpia con imagen grande, tu nombre y tus obras directamente debajo')
    }

    if (wantsSeparateTabs) {
      const requestedTabs: PageConfig[] = []
      const wantsBioTab =
        lower.includes('bio') ||
        lower.includes('biograf') ||
        lower.includes('acerca') ||
        lower.includes('sobre mí') ||
        lower.includes('sobre mi')

      if (wantsBioTab) {
        upsertNavPage(
          {
            slug: 'bio',
            title: 'Biografía',
            navLabel: 'Bio',
            isHome: false,
            showInNav: true,
            sections: [
              {
                id: createUniqueSectionId('bio'),
                type: 'bio',
                variant: 'split',
                visible: true,
                content: {
                  heading: 'Biografía',
                  discipline,
                  location: 'Lima, Perú · Archivo abierto',
                  text: bioText,
                  quote,
                  ...(heroImg ? { imageUrl: heroImg } : {}),
                },
              },
              {
                id: createUniqueSectionId('statement'),
                type: 'statement',
                variant: 'editorial',
                visible: true,
                content: {
                  eyebrow: 'Declaración artística',
                  quote,
                  author: siteTitle,
                },
                style: { colorScheme: 'soft', padding: 'md' },
              },
              {
                id: createUniqueSectionId('exhibitions'),
                type: 'exhibitions',
                variant: 'timeline',
                visible: true,
                content: {
                  heading: 'Trayectoria seleccionada',
                  exhibitions: [
                    {
                      year: new Date().getFullYear(),
                      title: 'Estudio Abierto & Archivo Reciente',
                      place: 'Lima, Perú',
                      kind: 'Individual',
                    },
                    {
                      year: new Date().getFullYear() - 1,
                      title: 'Materia y Silencio — Muestra Colectiva',
                      place: 'Espacio Contemporáneo Independiente',
                      kind: 'Colectiva',
                    },
                  ],
                },
              },
            ],
          },
          requestedTabs
        )
        highlights.push('Pestaña «Bio» creada con biografía curatorial, declaración artística y trayectoria')
      }

      if (wantsFutureProjects) {
        const useShortTitle =
          lower.includes('de futuros') ||
          lower.includes('otra de futuros') ||
          !lower.includes('proyectos futuros')
        const tabLabel = useShortTitle ? 'Futuros' : 'Proyectos futuros'
        const tabSlug = useShortTitle ? 'futuros' : 'proyectos-futuros'

        upsertNavPage(
          {
            slug: tabSlug,
            title: tabLabel,
            navLabel: tabLabel,
            isHome: false,
            showInNav: true,
            sections: [
              {
                id: createUniqueSectionId('feature-split'),
                type: 'feature-split',
                variant: 'image-right',
                visible: true,
                content: {
                  eyebrow: 'En desarrollo en taller',
                  heading: tabLabel,
                  body: `Próximas series, investigaciones espaciales, residencias y colaboraciones arquitectónicas que ${siteTitle} prepara para la temporada ${new Date().getFullYear()}–${new Date().getFullYear() + 1}.\n\nCada proyecto se desarrolla en diálogo directo con el espacio y los coleccionistas, con acceso anticipado a dossieres y visitas privadas al taller.`,
                  ctaText: 'Solicitar dossier anticipado',
                  ctaHref: '#cta-futuros',
                  ...(heroImg ? { imageUrl: heroImg } : {}),
                },
              },
              {
                id: createUniqueSectionId('exhibitions'),
                type: 'exhibitions',
                variant: 'timeline',
                visible: true,
                content: {
                  heading: 'Agenda de próximos proyectos',
                  exhibitions: [
                    {
                      year: new Date().getFullYear() + 1,
                      title: 'Nueva serie monocroma de gran formato',
                      place: 'Muestra individual · Inauguración por anunciar',
                      kind: 'Próxima',
                    },
                    {
                      year: new Date().getFullYear() + 1,
                      title: 'Edición limitada y libro de taller',
                      place: 'Publicación independiente · Tiraje numerado',
                      kind: 'Edición',
                    },
                    {
                      year: new Date().getFullYear(),
                      title: 'Residencia e intervención en espacio arquitectónico',
                      place: 'Proyecto en curso · Visitas con cita',
                      kind: 'En curso',
                    },
                  ],
                },
              },
              {
                id: 'cta-futuros',
                type: 'cta',
                variant: 'split',
                visible: true,
                content: {
                  title: 'Colaboraciones, exhibiciones y obras por encargo',
                  description:
                    '¿Eres curador, galería, arquitecto o coleccionista interesado en acceder antes de la inauguración?',
                  buttonText: 'Escribir al estudio',
                  status: 'open',
                },
              },
            ],
          },
          requestedTabs
        )
        highlights.push(`Pestaña «${tabLabel}» creada con proyecto curatorial, agenda y botón de contacto`)
      }

      if (lower.includes('exposic') || lower.includes('cv') || lower.includes('trayectoria')) {
        upsertNavPage(
          {
            slug: 'exposiciones',
            title: 'Exposiciones',
            navLabel: 'Exposiciones',
            isHome: false,
            showInNav: true,
            sections: [
              {
                id: createUniqueSectionId('exhibitions'),
                type: 'exhibitions',
                variant: 'timeline',
                visible: true,
                content: {
                  heading: 'Exposiciones y trayectoria',
                  exhibitions: [
                    {
                      year: new Date().getFullYear(),
                      title: 'Muestra individual / Estudio abierto',
                      place: 'Lima, Perú',
                      kind: 'Individual',
                    },
                  ],
                },
              },
            ],
          },
          requestedTabs
        )
        highlights.push('Pestaña «Exposiciones» creada en el menú principal')
      }

      if (lower.includes('contacto')) {
        upsertNavPage(
          {
            slug: 'contacto',
            title: 'Contacto',
            navLabel: 'Contacto',
            isHome: false,
            showInNav: true,
            sections: [
              {
                id: createUniqueSectionId('contact'),
                type: 'contact',
                variant: 'split',
                visible: true,
                content: {
                  heading: 'Contacto',
                  intro: 'Consultas de coleccionistas, galerías, prensa y proyectos a medida.',
                },
              },
            ],
          },
          requestedTabs
        )
        highlights.push('Pestaña «Contacto» creada en el menú principal')
      }

      if (requestedTabs.length > 0) {
        // Replace stale non-home tabs when user explicitly asked to create specific tabs
        next.pages = [home, ...requestedTabs]
        next.navigation = { ...next.navigation, type: 'top' }
      }
    }
  } else if (isFullBlueprintRequest && home) {
    if (next.customFront) next.customFront.enabled = false
    const { bioText, quote, discipline } = craftExtendedCuratorialBio(siteTitle, params.works)
    const heroImg = visible[0]?.images[0]
    if (heroImg && !next.identity.coverImageUrl) {
      next.identity.coverImageUrl = heroImg
    }

    const existingExhibitions =
      (home.sections.find((s) => s.type === 'exhibitions')?.content.exhibitions as unknown[]) ?? []
    const curatedSections: SectionConfig[] = [
      {
        id: 'cover',
        type: 'cover',
        variant: heroImg ? 'split' : 'minimal',
        visible: true,
        content: {
          eyebrow: 'Viewing Room & Archivo',
          headline: siteTitle,
          subtitle: `${discipline} · Obras seleccionadas`,
          ctaText: 'Explorar catálogo',
          ctaHref: '#artworks',
          ...(heroImg ? { imageUrl: heroImg } : {}),
        },
      },
      ...(visible.length >= 2
        ? [
            {
              id: createUniqueSectionId('featured-work'),
              type: 'featured-work' as const,
              variant: 'split',
              visible: true,
              content: {
                eyebrow: 'Obra destacada',
                workSlug: visible[0].slug,
                note:
                  visible[0].curatorialNote ||
                  visible[0].description ||
                  'Pieza central disponible directamente desde el estudio del artista.',
              },
            },
          ]
        : []),
      ...(series.length >= 2
        ? [
            {
              id: createUniqueSectionId('category-grid'),
              type: 'category-grid' as const,
              variant: 'overlay',
              visible: true,
              content: {
                columns: String(Math.min(3, series.length)),
                cards: series.slice(0, 3).map((s) => ({
                  title: s,
                  ctaLabel: 'VER SERIE →',
                  filterTag: s,
                  imageUrl: '',
                })),
              },
            },
          ]
        : []),
      {
        id: 'artworks',
        type: 'artworks',
        variant: wantsEditorial ? 'list' : 'grid',
        visible: true,
        content: {
          title: 'Obras seleccionadas',
          subtitle:
            visible.length > 0
              ? `${visible.length} piezas catalogadas`
              : 'Catálogo conectado con Qatalog',
          enableFilters: true,
          enableSearch: visible.length >= 6,
          showSold: true,
          showPrices: !lower.includes('sin precio') && !lower.includes('ocultar precio'),
        },
      },
      {
        id: createUniqueSectionId('statement'),
        type: 'statement',
        variant: 'editorial',
        visible: true,
        content: {
          eyebrow: 'Statement artístico',
          quote,
          author: siteTitle,
        },
        style: { colorScheme: 'soft', padding: 'md' },
      },
      {
        id: 'bio',
        type: 'bio',
        variant: 'split',
        visible: true,
        content: {
          heading: 'Biografía y práctica',
          discipline,
          text: bioText,
        },
      },
      {
        id: 'exhibitions',
        type: 'exhibitions',
        variant: 'timeline',
        visible: true,
        content: {
          heading: 'Exposiciones y trayectoria',
          exhibitions:
            existingExhibitions.length > 0
              ? existingExhibitions
              : [
                  {
                    year: new Date().getFullYear(),
                    title: 'Selección reciente de taller',
                    place: 'Exhibición permanente / Estudio abierto',
                    kind: 'Actual',
                  },
                  {
                    year: new Date().getFullYear() - 1,
                    title: 'Muestra colectiva contemporánea',
                    place: 'Espacio cultural independiente',
                    kind: 'Colectiva',
                  },
                ],
        },
      },
      {
        id: createUniqueSectionId('cta'),
        type: 'cta',
        variant: 'split',
        visible: true,
        content: {
          title: 'Adquisiciones, visitas de estudio y obra por encargo',
          description:
            'Solicita dossier en alta resolución, cotización de envío o agenda una visita privada al taller.',
          buttonText: 'Contactar al estudio',
          status: 'open',
        },
      },
      {
        id: 'contact',
        type: 'contact',
        variant: 'split',
        visible: true,
        content: {
          heading: 'Contacto directo',
          intro:
            'Consultas de coleccionistas, galerías, prensa y proyectos de arquitectura.',
          ...(home.sections.find((s) => s.type === 'contact')?.content ?? {}),
        },
      },
    ]

    home.sections = curatedSections
    highlights.push('Portada curatorial + Obra destacada + Catálogo filtrado')
    highlights.push('Biografía curatorial extensa de 3 párrafos + Statement')
    highlights.push('Cronología de Exposiciones activada + bloque de Adquisiciones')
  } else if (home) {
    // Targeted conversational edits
    if (
      lower.includes('bio') ||
      lower.includes('biograf') ||
      lower.includes('statement') ||
      lower.includes('manifiesto')
    ) {
      const { bioText, quote, discipline } = craftExtendedCuratorialBio(siteTitle, params.works)
      let bioSec = home.sections.find((s) => s.type === 'bio')
      if (!bioSec) {
        bioSec = { id: 'bio', type: 'bio', variant: 'split', visible: true, content: {} }
        home.sections.push(bioSec)
      }
      bioSec.visible = true
      bioSec.content = {
        ...bioSec.content,
        heading: String(bioSec.content.heading ?? '').trim() || 'Biografía curatorial',
        discipline: String(bioSec.content.discipline ?? '').trim() || discipline,
        text: bioText,
        quote,
      }
      highlights.push('Biografía curatorial extendida (3 párrafos + cita destacada) redactada a partir de tus obras')
    }

    if (lower.includes('exposic') || lower.includes('cv') || lower.includes('trayectoria')) {
      let exhSec = home.sections.find((s) => s.type === 'exhibitions')
      if (!exhSec) {
        exhSec = {
          id: 'exhibitions',
          type: 'exhibitions',
          variant: lower.includes('tarjeta') ? 'cards' : 'timeline',
          visible: true,
          content: {},
        }
        home.sections.push(exhSec)
      }
      exhSec.visible = true
      exhSec.variant = lower.includes('tarjeta')
        ? 'cards'
        : lower.includes('lista')
          ? 'list'
          : 'timeline'
      const curList = Array.isArray(exhSec.content.exhibitions) ? exhSec.content.exhibitions : []
      exhSec.content = {
        ...exhSec.content,
        heading: 'Exposiciones y trayectoria',
        exhibitions:
          curList.length > 0
            ? curList
            : [
                {
                  year: new Date().getFullYear(),
                  title: 'Muestra individual / Estudio abierto',
                  place: 'Lima, Perú',
                  kind: 'Individual',
                },
                {
                  year: new Date().getFullYear() - 1,
                  title: 'Exposición colectiva anual',
                  place: 'Galería contemporánea',
                  kind: 'Colectiva',
                },
              ],
      }
      highlights.push('Sección de Exposiciones y CV activada y estructurada')
    }

    if (lower.includes('prensa') || lower.includes('premio')) {
      home.sections.push({
        id: createUniqueSectionId('press'),
        type: 'press',
        variant: 'cards',
        visible: true,
        content: {
          title: 'Prensa, publicaciones y premios',
          items: [
            {
              title: `Conversación en el taller con ${siteTitle}`,
              publication: 'Revista de Arte Contemporáneo',
              year: String(new Date().getFullYear()),
              quote: 'Una investigación honesta sobre materia, escala y silencio.',
            },
          ],
        },
      })
      highlights.push('Sección de Prensa y publicaciones agregada')
    }

    if (lower.includes('encargo') || lower.includes('comision') || lower.includes('cta')) {
      home.sections.push({
        id: createUniqueSectionId('cta'),
        type: 'cta',
        variant: 'split',
        visible: true,
        content: {
          title: 'Obras a medida y proyectos espaciales',
          description: 'Conversamos sobre formato, soporte y plazos para arquitectura o colección.',
          buttonText: 'Consultar encargo',
          status: 'open',
        },
      })
      highlights.push('Bloque de Encargos y proyectos a medida agregado')
    }

    if (lower.includes('ocultar precio') || lower.includes('sin precio')) {
      for (const s of home.sections) {
        if (s.type === 'artworks') s.content.showPrices = false
      }
      next.button.buyText = 'Consultar disponibilidad'
      highlights.push('Precios ocultos en grilla (modo galería "Consultar disponibilidad")')
    } else if (lower.includes('mostrar precio') || lower.includes('con precio')) {
      for (const s of home.sections) {
        if (s.type === 'artworks') s.content.showPrices = true
      }
      highlights.push('Precios visibles en tarjetas del catálogo')
    }

    if (lower.includes('2 columnas')) {
      next.sizes.columns = '2'
      highlights.push('Catálogo en 2 columnas grandes de galería')
    } else if (lower.includes('3 columnas')) {
      next.sizes.columns = '3'
      highlights.push('Catálogo en 3 columnas equilibradas')
    } else if (lower.includes('4 columnas')) {
      next.sizes.columns = '4'
      highlights.push('Catálogo en 4 columnas tipo archivo')
    }
  }

  if (highlights.length === 0) {
    // Helpful default enhancement when user writes a general aesthetic request
    const { bioText, quote, discipline } = craftExtendedCuratorialBio(siteTitle, params.works)
    const bioSec = home?.sections.find((s) => s.type === 'bio')
    if (bioSec && String(bioSec.content.text ?? '').trim().length < 120) {
      bioSec.content.text = bioText
      bioSec.content.quote = quote
      bioSec.content.discipline = discipline
      highlights.push('Biografía curatorial ampliada automáticamente')
    }
    const exhSec = home?.sections.find((s) => s.type === 'exhibitions')
    if (exhSec && !exhSec.visible) {
      exhSec.visible = true
      highlights.push('Sección de Exposiciones activada en tu página')
    }
    next.styleTokens.spacing = 'spacious'
    highlights.push('Aire museográfico ajustado para resaltar tus obras')
  }

  const validated = SiteConfigSchema.parse(normalizeSiteConfig(next))
  return {
    newConfig: validated,
    reply: `Preparé una vista previa en el lienzo: ${highlights.join(' · ')}. Cambia entre las pestañas en la barra superior para revisar cada página y pulsa «Aplicar cambio» si quieres conservarlo.`,
    highlights,
    mode: 'curatorial-engine',
    providerLabel: 'Motor curatorial',
  }
}
