import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getArtistOwnerContact } from '@/lib/onboarding/artist-onboarding'
import { getStorageAdapter } from '@/lib/storage'
import { getWorksRepository } from '@/lib/works/repository'
import { createQuadroCheckoutSession } from '@/lib/checkout/sites-checkout'

const BodySchema = z.object({
  artistSlug: z.string().trim().min(1).max(80),
  artworkSlug: z.string().trim().min(1).max(160),
  returnUrl: z.string().trim().max(500).optional(),
})

export async function POST(request: Request) {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'artistSlug y artworkSlug son requeridos' },
      { status: 400 }
    )
  }

  const { artistSlug, artworkSlug } = parsed.data
  const worksRepo = getWorksRepository()
  const artwork = await worksRepo.getWork(artistSlug, artworkSlug)
  if (!artwork) {
    return NextResponse.json({ ok: false, error: 'Obra no encontrada' }, { status: 404 })
  }
  if (artwork.sold) {
    return NextResponse.json({ ok: false, error: 'Esta obra ya fue vendida.' }, { status: 409 })
  }
  if (artwork.price === undefined || artwork.price <= 0) {
    return NextResponse.json(
      { ok: false, error: 'Esta obra es bajo consulta; contáctanos por WhatsApp.' },
      { status: 400 }
    )
  }

  const owner = await getArtistOwnerContact(artistSlug)
  if (!owner?.email) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Este sitio es una demostración y no tiene pagos habilitados.',
      },
      { status: 409 }
    )
  }

  const published = await getStorageAdapter().getPublished(artistSlug)
  const artistName = published?.identity.siteTitle?.trim() || owner.displayName || artistSlug
  const siteOrigin = (
    process.env.NEXT_PUBLIC_BASE_URL?.trim() || 'https://crea.quadro-nt.com'
  ).replace(/\/+$/, '')

  let safeReturnUrl = `https://${artistSlug}.quadro-nt.com/obras/${encodeURIComponent(artworkSlug)}`
  if (parsed.data.returnUrl && /^https?:\/\//i.test(parsed.data.returnUrl)) {
    try {
      const u = new URL(parsed.data.returnUrl)
      if (u.hostname === 'quadro-nt.com' || u.hostname.endsWith('.quadro-nt.com')) {
        safeReturnUrl = u.toString()
      }
    } catch {
      // keep default
    }
  }

  try {
    const session = await createQuadroCheckoutSession({
      artistSlug,
      artistName,
      artistEmail: owner.email,
      artwork,
      siteOrigin,
      returnUrl: safeReturnUrl,
    })
    return NextResponse.json({
      ok: true,
      token: session.token,
      checkoutUrl: session.checkoutUrl,
    })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'No pudimos iniciar el checkout seguro de Quadro.'
    return NextResponse.json({ ok: false, error: message }, { status: 502 })
  }
}
