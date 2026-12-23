import { describe, it, expect, jest } from '@jest/globals'
import {
  enrichSiteConfigFromQatalog,
  fetchQatalogArtistBundle,
  mergeQatalogWorks,
  signQatalogSitesSyncRequest,
} from '@/lib/qatalog/sync'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'

describe('Qatalog Hybrid Sync (Mix A + B)', () => {
  it('signs S2S request deterministically with normalized email', () => {
    const sig1 = signQatalogSitesSyncRequest('secret-123', 'Artista@Quadro-NT.com ', 1798000000)
    const sig2 = signQatalogSitesSyncRequest('secret-123', 'artista@quadro-nt.com', 1798000000)
    expect(sig1).toBe(sig2)
    expect(sig1).toMatch(/^sha256=[0-9a-f]{64}$/)
  })

  it('fetches via S2S sites_sync.php when QUADRO_COMMERCIAL_SSO_SECRET is provided', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        found: true,
        profile: {
          handle: 'valeria-montes',
          display_name: 'Valeria Montes',
          bio: 'Pintora contemporánea en Lima.',
          discipline: 'Pintura al óleo',
          location: 'Lima, Perú',
          contact_instagram: 'valeriamontes.art',
          contact_whatsapp: '+51 999 111 222',
          avatar_url: '/api/free/media/public_image.php?kind=avatar&handle=valeria-montes',
          price_visibility: 'show',
        },
        projects: [
          { id: 10, name: 'Horizontes', slug: 'horizontes', description: '', artwork_ids: [101] },
        ],
        artworks: [
          {
            id: 101,
            title: 'Luz sobre Lino',
            year: 2026,
            medium: 'Óleo sobre lino',
            dimensions: '120 × 90 cm',
            price: 1800,
            currency: 'USD',
            price_visibility: 'show',
            status: 'Disponible',
            sold: false,
            series: 'Horizontes',
            tags: ['Horizontes', 'Pintura'],
            images: [{ slot: 1, url: '/api/free/media/public_image.php?kind=artwork&id=101', permanent: true }],
          },
        ],
        exhibitions: [
          { title: 'Materia Viva', place: 'MAC Lima', year: 2025, kind: 'Colectiva' },
        ],
      }),
    })) as unknown as typeof fetch

    const bundle = await fetchQatalogArtistBundle({
      email: 'valeria@quadro-nt.com',
      hubOrigin: 'https://quadro-nt.com',
      ssoSecret: 'shared-secret',
      fetchImpl: mockFetch,
    })

    expect(bundle.found).toBe(true)
    expect(bundle.mode).toBe('s2s')
    expect(bundle.profile?.displayName).toBe('Valeria Montes')
    expect(bundle.artworks).toHaveLength(1)
    expect(bundle.artworks[0].images[0].url).toBe(
      'https://quadro-nt.com/api/free/media/public_image.php?kind=artwork&id=101'
    )
    expect(bundle.exhibitions[0].title).toBe('Materia Viva')
  })

  it('merges Qatalog truth while preserving web-only curatorialNote, hiddenFromWeb, longer web description, and manual works', () => {
    const existing: Artwork[] = [
      {
        slug: 'obra-exclusiva-web',
        title: 'Boceto de archivo',
        year: 2022,
        medium: 'Carboncillo',
        dimensions: '30 × 20 cm',
        currency: 'USD',
        sold: false,
        images: ['https://quadro-nt.com/uploads/test/boceto.webp'],
        tags: ['Archivo'],
        source: 'manual',
      },
      {
        slug: 'luz-sobre-lino',
        title: 'Luz sobre Lino',
        year: 2025,
        medium: 'Óleo',
        dimensions: '120 × 90 cm',
        price: 1500,
        currency: 'USD',
        sold: false,
        images: ['https://quadro-nt.com/old.webp'],
        description:
          'Descripción extendida escrita en la web con análisis completo de la serie, soporte y montaje.',
        curatorialNote: 'Nota curatorial privada escrita para el viewing room web.',
        hiddenFromWeb: true,
        featured: true,
        qatalogId: 101,
        source: 'qatalog',
        tags: ['Destacada'],
      },
    ]

    const { works, added, updated } = mergeQatalogWorks(existing, [
      {
        qatalogId: 101,
        title: 'Luz sobre Lino',
        year: 2026,
        medium: 'Óleo sobre lino belga',
        dimensions: '120 × 90 cm',
        price: 1950,
        currency: 'USD',
        sold: true,
        description: 'Nota corta de Qatalog',
        tags: ['Horizontes'],
        series: 'Horizontes',
        images: ['https://quadro-nt.com/new.webp'],
      },
      {
        qatalogId: 102,
        title: 'Marea Nocturna',
        year: 2026,
        medium: 'Acrílico',
        dimensions: '100 × 100 cm',
        price: 1200,
        currency: 'USD',
        sold: false,
        tags: ['Horizontes'],
        images: ['https://quadro-nt.com/marea.webp'],
      },
    ])

    expect(updated).toBe(1)
    expect(added).toBe(1)
    expect(works).toHaveLength(3)
    // Preserves manual work and order
    expect(works[0].slug).toBe('obra-exclusiva-web')
    // Updates Qatalog price & sold status while preserving curatorialNote, hiddenFromWeb, featured & longer web description
    expect(works[1].price).toBe(1950)
    expect(works[1].sold).toBe(true)
    expect(works[1].curatorialNote).toBe('Nota curatorial privada escrita para el viewing room web.')
    expect(works[1].hiddenFromWeb).toBe(true)
    expect(works[1].featured).toBe(true)
    expect(works[1].description).toContain('Descripción extendida escrita en la web')
    expect(works[1].tags).toEqual(expect.arrayContaining(['Destacada', 'Horizontes']))
    expect(works[2].title).toBe('Marea Nocturna')
  })

  it('enriches SiteConfig with Qatalog cover, bio, WhatsApp, and activates exhibitions without clobbering a long custom bio', () => {
    const customBioConfig = JSON.parse(JSON.stringify(defaultSiteConfig))
    const bioSection = customBioConfig.pages[0].sections.find((s: { type: string }) => s.type === 'bio')
    bioSection.content.text = 'Biografía larga escrita especialmente por la artista para su sitio web.'

    const mergedWorks: Artwork[] = [
      {
        slug: 'obra-1',
        title: 'Obra 1',
        year: 2026,
        medium: 'Óleo',
        dimensions: '100 × 80 cm',
        currency: 'USD',
        sold: false,
        images: ['https://quadro-nt.com/obra1.webp'],
        tags: [],
        qatalogId: 1,
        source: 'qatalog',
      },
    ]

    const enriched = enrichSiteConfigFromQatalog(
      customBioConfig,
      {
        found: true,
        mode: 's2s',
        profile: {
          handle: 'valeria',
          displayName: 'Valeria',
          bio: 'Bio corta de Qatalog',
          discipline: 'Pintura',
          location: 'Lima',
          instagram: '@valeria',
          whatsapp: '+51999888777',
          avatarUrl: 'https://quadro-nt.com/avatar.webp',
          priceVisibility: 'show',
        },
        artworks: [],
        projects: [],
        exhibitions: [{ title: 'Individual 2026', place: 'Galería Forum', year: 2026, kind: 'Individual' }],
      },
      mergedWorks
    )

    expect(enriched.identity.coverImageUrl).toBe('https://quadro-nt.com/obra1.webp')
    const nextBio = enriched.pages[0].sections.find((s) => s.type === 'bio')!
    expect(nextBio.content.text).toBe(
      'Biografía larga escrita especialmente por la artista para su sitio web.'
    )
    const nextExh = enriched.pages[0].sections.find((s) => s.type === 'exhibitions')!
    expect(nextExh.visible).toBe(true)
    expect(nextExh.content.exhibitions).toHaveLength(1)
    expect(enriched.header?.whatsappNumber).toBe('51999888777')
  })
})
