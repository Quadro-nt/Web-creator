import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BuyButton } from '../BuyButton'
import type { Artwork } from '@/lib/schemas/works.schema'
import { defaultSiteConfig, type SiteConfig } from '@/lib/schemas/site-config.schema'

const baseArtwork: Artwork = {
  slug: 'obra-1',
  title: 'Noche de luna',
  year: 2023,
  medium: 'oleo sobre lienzo',
  dimensions: '80 x 100 cm',
  price: 1200,
  currency: 'PEN',
  sold: false,
  images: ['https://example.com/obra-1.jpg'],
  tags: [],
}

const ORIGINAL_WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
const ORIGINAL_BASE_URL = process.env.NEXT_PUBLIC_BASE_URL

describe('BuyButton', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = '51999000000'
    process.env.NEXT_PUBLIC_BASE_URL = 'http://localhost:3000'
  })

  afterEach(() => {
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = ORIGINAL_WHATSAPP
    process.env.NEXT_PUBLIC_BASE_URL = ORIGINAL_BASE_URL
  })

  it('renders primary Quadro checkout button and secondary WhatsApp inquiry link when priced', () => {
    render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" />)
    const buyBtn = screen.getByRole('button', { name: 'Comprar ahora' })
    expect(buyBtn).toBeTruthy()
    expect(screen.getByText(/Pago seguro con tarjeta o PayPal/i)).toBeTruthy()

    const waLink = screen.getByRole('link', { name: 'Consultar por WhatsApp' }) as HTMLAnchorElement
    expect(waLink.getAttribute('href')).toContain('wa.me')
  })

  it('includes the artwork title and accented copy in the prebuilt WhatsApp message', () => {
    render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" />)
    const link = screen.getByRole('link', { name: 'Consultar por WhatsApp' }) as HTMLAnchorElement
    const href = link.getAttribute('href') ?? ''
    const decoded = decodeURIComponent(href)
    expect(decoded).toContain(baseArtwork.title)
    expect(decoded).toContain('Más info en:')
  })

  it('calls POST /api/checkout/start when clicking Comprar ahora', async () => {
    const mockFetch = jest.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, checkoutUrl: 'https://quadro-nt.com/pagar/abc123' }),
    } as Response)
    global.fetch = mockFetch

    render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" />)
    fireEvent.click(screen.getByRole('button', { name: 'Comprar ahora' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/checkout/start',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"artworkSlug":"obra-1"'),
        })
      )
    })
  })

  it('renders nothing when the artwork is sold', () => {
    const sold: Artwork = { ...baseArtwork, sold: true }
    const { container } = render(<BuyButton artwork={sold} artistSlug="luna-vega" />)
    expect(container.firstChild).toBeNull()
  })

  it('still renders Quadro checkout button when priced even without WhatsApp configured', () => {
    delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
    render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" />)
    expect(screen.getByRole('button', { name: 'Comprar ahora' })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('renders nothing when artwork has no price and NEXT_PUBLIC_WHATSAPP_NUMBER is not configured', () => {
    delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
    const { price: _omitted, ...noPriceArtwork } = baseArtwork
    const { container } = render(<BuyButton artwork={noPriceArtwork} artistSlug="luna-vega" />)
    expect(container.firstChild).toBeNull()
  })

  describe('with SiteConfig', () => {
    it('uses config button shape, style, buyText and header whatsappNumber', () => {
      delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
      const config: SiteConfig = {
        ...defaultSiteConfig,
        button: { shape: 'square', style: 'outlined', buyText: 'Adquirir obra' },
        header: { layout: 'left', whatsappNumber: '+51 987-654-321' },
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={config} />)
      const btn = screen.getByRole('button', { name: 'Adquirir obra' })
      expect(btn.getAttribute('data-shape')).toBe('square')
      expect(btn.getAttribute('data-style')).toBe('outlined')
      const waLink = screen.getByRole('link', { name: 'Consultar por WhatsApp' })
      expect(waLink.getAttribute('href')).toContain('https://wa.me/51987654321?text=')
    })

    it('upgrades legacy "Consultar obra" buyText to "Comprar ahora" on priced artworks', () => {
      const config: SiteConfig = {
        ...defaultSiteConfig,
        button: { shape: 'square', style: 'outlined', buyText: 'Consultar obra' },
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={config} />)
      expect(screen.getByRole('button', { name: 'Comprar ahora' })).toBeTruthy()
    })

    it('falls back through footer.whatsapp, contact section, and env var', () => {
      delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER
      const footerConfig: SiteConfig = {
        ...defaultSiteConfig,
        footer: { enabled: true, whatsapp: '51 911 222 333' },
      }
      const { unmount } = render(
        <BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={footerConfig} />,
      )
      expect(screen.getByRole('link').getAttribute('href')).toContain('https://wa.me/51911222333?')
      unmount()

      const contactConfig: SiteConfig = {
        ...defaultSiteConfig,
        pages: [
          {
            slug: 'home',
            title: 'Mi Sitio de Arte',
            isHome: true,
            showInNav: true,
            sections: [
              {
                id: 'contact',
                type: 'contact',
                variant: 'simple',
                visible: true,
                content: { whatsapp: '+51 944 555 666' },
              },
            ],
          },
        ],
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={contactConfig} />)
      expect(screen.getByRole('link').getAttribute('href')).toContain('https://wa.me/51944555666?')
    })

    it('shows "Consultar precio" via WhatsApp when artwork has no price', () => {
      const { price: _omitted, ...noPriceArtwork } = baseArtwork
      const config: SiteConfig = {
        ...defaultSiteConfig,
        button: { shape: 'rounded', style: 'filled', buyText: 'Comprar' },
        header: { layout: 'left', whatsappNumber: '51999000111' },
      }
      render(<BuyButton artwork={noPriceArtwork} artistSlug="luna-vega" config={config} />)
      expect(screen.getByText('Consultar precio')).toBeTruthy()
    })

    it('builds subdomain artwork URL in WhatsApp message from NEXT_PUBLIC_BASE_URL', () => {
      process.env.NEXT_PUBLIC_BASE_URL = 'https://quadro-nt.com'
      const config: SiteConfig = {
        ...defaultSiteConfig,
        header: { layout: 'left', whatsappNumber: '51999000111' },
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={config} />)
      const href = screen.getByRole('link').getAttribute('href') ?? ''
      expect(decodeURIComponent(href)).toContain('https://luna-vega.quadro-nt.com/obras/obra-1')
    })

    it('builds localhost subdomain artwork URL when NEXT_PUBLIC_BASE_URL is localhost', () => {
      process.env.NEXT_PUBLIC_BASE_URL = 'http://localhost:3000'
      const config: SiteConfig = {
        ...defaultSiteConfig,
        header: { layout: 'left', whatsappNumber: '51999000111' },
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={config} />)
      const href = screen.getByRole('link').getAttribute('href') ?? ''
      expect(decodeURIComponent(href)).toContain('http://luna-vega.localhost:3000/obras/obra-1')
    })

    it('does not duplicate artist subdomain when NEXT_PUBLIC_BASE_URL already includes it', () => {
      process.env.NEXT_PUBLIC_BASE_URL = 'https://luna-vega.quadro-nt.com'
      const config: SiteConfig = {
        ...defaultSiteConfig,
        header: { layout: 'left', whatsappNumber: '51999000111' },
      }
      render(<BuyButton artwork={baseArtwork} artistSlug="luna-vega" config={config} />)
      const href = screen.getByRole('link').getAttribute('href') ?? ''
      expect(decodeURIComponent(href)).toContain('https://luna-vega.quadro-nt.com/obras/obra-1')
    })
  })
})
