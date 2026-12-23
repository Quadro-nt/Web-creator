import { describe, it, expect } from '@jest/globals'
import { architectSiteFromPrompt } from '@/lib/ai/architect'
import { buildCustomFrontSrcDoc } from '@/components/templates/shared/CustomFrontRenderer'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'

const sampleWorks: Artwork[] = [
  {
    slug: 'materia-01',
    title: 'Materia Silenciosa I',
    year: 2025,
    medium: 'Óleo y tierra sobre lino',
    dimensions: '150 × 120 cm',
    price: 2400,
    currency: 'USD',
    sold: false,
    series: 'Territorios',
    images: ['/demo/luna-vega/work-1.jpg'],
    tags: ['Territorios', 'Pintura'],
  },
  {
    slug: 'materia-02',
    title: 'Materia Silenciosa II',
    year: 2026,
    medium: 'Óleo sobre lino',
    dimensions: '120 × 100 cm',
    price: 1900,
    currency: 'USD',
    sold: false,
    series: 'Umbrales',
    images: ['/demo/luna-vega/work-2.jpg'],
    tags: ['Umbrales'],
  },
]

describe('Conversational AI Web & Front Architect', () => {
  it('builds a complete Viewing Room site from scratch with extended bio, featured work, series, and exhibitions', async () => {
    const res = await architectSiteFromPrompt({
      currentConfig: {
        ...defaultSiteConfig,
        identity: { siteTitle: 'Elena Ríos' },
      },
      prompt: 'Ármame mi web completa desde cero estilo viewing room con bio larga y exposiciones',
      works: sampleWorks,
    })

    const home = res.newConfig.pages[0]
    const types = home.sections.filter((s) => s.visible).map((s) => s.type)
    expect(types).toContain('cover')
    expect(types).toContain('featured-work')
    expect(types).toContain('artworks')
    expect(types).toContain('bio')
    expect(types).toContain('exhibitions')

    const bio = home.sections.find((s) => s.type === 'bio')!
    expect(String(bio.content.text).length).toBeGreaterThan(250)
    expect(String(bio.content.text)).toContain('Elena Ríos')
  })

  it('generates a bespoke Cargo-style Custom HTML/CSS Front wired to window.QUADRO_SITE', async () => {
    const res = await architectSiteFromPrompt({
      currentConfig: {
        ...defaultSiteConfig,
        identity: { siteTitle: 'Elena Ríos' },
      },
      prompt: 'Genera un Front HTML desde cero estilo Cargo oscuro para mis obras',
      works: sampleWorks,
    })

    expect(res.newConfig.customFront?.enabled).toBe(true)
    expect(res.newConfig.customFront?.html).toContain('window.QUADRO_SITE')

    const srcDoc = buildCustomFrontSrcDoc({
      html: res.newConfig.customFront!.html,
      css: res.newConfig.customFront!.css,
      config: res.newConfig,
      works: sampleWorks,
      artistSlug: 'elena-rios',
      frameChannelId: 'ch-1',
    })
    expect(srcDoc).toContain('Materia Silenciosa I')
    expect(srcDoc).toContain('Elena Ríos')
  })

  it('handles minimalist home + separate Bio and Proyectos futuros tabs from natural Spanish prompt', async () => {
    const res = await architectSiteFromPrompt({
      currentConfig: {
        ...defaultSiteConfig,
        announcementBar: {
          enabled: true,
          backgroundColor: '#F4A2C2',
          textColor: '#111111',
          messages: ['NUEVA COLECCIÓN DISPONIBLE'],
        },
        identity: { siteTitle: 'Pedro Sanchesz' },
      },
      prompt:
        'completamente minimalista. en el inicio, quiero que sea una foto grande con mi nombre, debajo directamente mis obras y 2 pestañas distintas donde cuente mi BIO y mis proyectos futuros.',
      works: sampleWorks,
    })

    expect(res.newConfig.template).toBe('minimal-gallery')
    expect(res.newConfig.announcementBar?.enabled).toBe(false)

    const home = res.newConfig.pages.find((p) => p.isHome)!
    expect(home.sections.map((s) => s.type)).toEqual(['cover', 'artworks'])
    expect(home.sections[0].variant).toBe('full-bleed')

    const navSlugs = res.newConfig.pages.filter((p) => p.showInNav).map((p) => p.slug)
    expect(navSlugs).toContain('bio')
    expect(navSlugs).toContain('proyectos-futuros')
  })

  it('honors strict black-and-white minimalist prompt without triggering dark mode and replaces stale tabs with Bio + Futuros', async () => {
    const res = await architectSiteFromPrompt({
      currentConfig: {
        ...defaultSiteConfig,
        template: 'immersive',
        announcementBar: {
          enabled: true,
          backgroundColor: '#F4A2C2',
          textColor: '#111111',
          messages: ['ENVÍO GRATIS EN OBRAS ORIGINALES'],
        },
        header: {
          layout: 'centered',
          backgroundColor: '#000000',
          textColor: '#FFFFFF',
          showSearchIcon: true,
        },
        pages: [
          defaultSiteConfig.pages[0],
          {
            slug: 'nuevos-proyectos',
            title: 'Nuevos Proyectos',
            isHome: false,
            showInNav: true,
            sections: [],
          },
        ],
        identity: { siteTitle: 'Lionel Arts', coverImageUrl: '/uploads/lionel-arts/cover.jpg' },
      },
      prompt:
        'Dame algo minimalista por completo. solo blanco y negro. En la portada una imagen, mi nombre, luego directo las obras. Luego crea 2 pestañas a parte. una que sea de BIO y otra de Futuros. Inventa por completo estas últimas 2',
      works: sampleWorks,
    })

    expect(res.newConfig.template).toBe('minimal-gallery')
    expect(res.newConfig.styleTokens.background).toBe('#FFFFFF')
    expect(res.newConfig.styleTokens.text).toBe('#0A0A0A')
    expect(res.newConfig.styleTokens.accent).toBe('#111111')
    expect(res.newConfig.announcementBar?.enabled).toBe(false)
    expect(res.newConfig.header?.backgroundColor).toBe('#FFFFFF')
    expect(res.newConfig.header?.layout).toBe('left')

    const home = res.newConfig.pages.find((p) => p.isHome)!
    expect(home.sections.map((s) => s.type)).toEqual(['cover', 'artworks'])
    expect(home.sections[0].variant).toBe('full-bleed')

    const slugs = res.newConfig.pages.map((p) => p.slug)
    expect(slugs).toContain('bio')
    expect(slugs).toContain('futuros')
    expect(slugs).not.toContain('nuevos-proyectos')
  })
})
