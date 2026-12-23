'use client'

import { useState } from 'react'
import type { Artwork } from '@/lib/schemas/works.schema'
import type { SiteConfig } from '@/lib/schemas/site-config.schema'
import { Button } from './Button'

type Props = {
  artwork: Artwork
  artistSlug: string
  config?: SiteConfig | null
}

function extractDigits(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\D/g, '') : ''
}

function resolveWhatsappNumber(config?: SiteConfig | null): string {
  if (!config) {
    return extractDigits(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER)
  }

  const contactSection = config.pages
    .flatMap((p) => p.sections)
    .find((s) => s.type === 'contact')
  const candidates = [
    config.header?.whatsappNumber,
    config.footer?.whatsapp,
    contactSection?.content?.whatsapp,
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER,
  ]

  for (const candidate of candidates) {
    const digits = extractDigits(candidate)
    if (digits) return digits
  }

  return ''
}

function buildArtworkUrl(baseUrl: string, artistSlug: string, artworkSlug: string): string {
  if (!baseUrl) {
    return `/obras/${artworkSlug}`
  }
  try {
    const parsed = new URL(baseUrl)
    const host = parsed.hostname.startsWith(`${artistSlug}.`)
      ? parsed.host
      : `${artistSlug}.${parsed.host}`
    return `${parsed.protocol}//${host}/obras/${artworkSlug}`
  } catch {
    return `${baseUrl}/obras/${artworkSlug}`
  }
}

export function BuyButton({ artwork, artistSlug, config }: Props) {
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  if (artwork.sold) return null

  const number = resolveWhatsappNumber(config)
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? ''
  const artworkUrl = buildArtworkUrl(baseUrl, artistSlug, artwork.slug)
  const message = `Hola, me interesa la obra '${artwork.title}' (${artwork.year}) de ${artistSlug}. Más info en: ${artworkUrl}`
  const waUrl = number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : ''

  const shape = config ? config.button.shape : 'pill'
  const style = config ? config.button.style : 'filled'

  // Artwork without a fixed price -> inquire via WhatsApp
  if (artwork.price === undefined || artwork.price <= 0) {
    if (!waUrl) return null
    return (
      <Button href={waUrl} shape={shape} style={style}>
        Consultar precio
      </Button>
    )
  }

  const rawBuyText = config?.button.buyText?.trim() || ''
  const primaryLabel =
    rawBuyText && !/whatsapp|consultar/i.test(rawBuyText) ? rawBuyText : 'Comprar ahora'

  async function handleStartQuadroCheckout() {
    if (startingCheckout) return
    setStartingCheckout(true)
    setCheckoutError(null)
    try {
      const returnUrl =
        typeof window !== 'undefined' && window.location?.href ? window.location.href : undefined
      const res = await fetch('/api/checkout/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          artistSlug,
          artworkSlug: artwork.slug,
          ...(returnUrl ? { returnUrl } : {}),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        checkoutUrl?: string
        error?: string
      }
      if (!res.ok || !data.ok || !data.checkoutUrl) {
        throw new Error(data.error || 'No pudimos abrir el pago seguro en este momento.')
      }
      window.location.assign(data.checkoutUrl)
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'No pudimos iniciar el checkout seguro.'
      )
      setStartingCheckout(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
        <Button
          onClick={() => void handleStartQuadroCheckout()}
          shape={shape}
          style={style}
        >
          {startingCheckout ? 'Abriendo pago seguro…' : primaryLabel}
        </Button>

        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: '0.84rem',
              color: 'inherit',
              opacity: 0.78,
              textDecoration: 'underline',
              textUnderlineOffset: '4px',
            }}
          >
            Consultar por WhatsApp
          </a>
        )}
      </div>

      <span style={{ fontSize: '0.74rem', opacity: 0.65 }}>
        Pago seguro con tarjeta o PayPal · Respaldo Quadro
      </span>

      {checkoutError && (
        <p role="alert" style={{ margin: 0, fontSize: '0.78rem', color: '#B91C1C' }}>
          {checkoutError}
        </p>
      )}
    </div>
  )
}
