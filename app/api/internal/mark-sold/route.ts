import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  getSitesS2sSecret,
  inferIsEdition,
  verifySitesCheckoutBody,
} from '@/lib/checkout/sites-checkout'
import { getWorksRepository } from '@/lib/works/repository'

const BodySchema = z.object({
  artistSlug: z.string().trim().min(1).max(80),
  artworkSlug: z.string().trim().min(1).max(160),
  orderId: z.number().int().positive().optional(),
})

export async function POST(request: Request) {
  const rawBody = await request.text()
  const auth = verifySitesCheckoutBody({
    secret: getSitesS2sSecret(),
    rawTs: request.headers.get('x-quadro-sites-ts') ?? '',
    rawBody,
    rawSignature: request.headers.get('x-quadro-sites-signature') ?? '',
  })

  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status })
  }

  let json: unknown
  try {
    json = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 })
  }

  const { artistSlug, artworkSlug } = parsed.data
  const repo = getWorksRepository()
  const works = await repo.getWorks(artistSlug)
  const idx = works.findIndex((w) => w.slug === artworkSlug)
  if (idx < 0) {
    return NextResponse.json({ ok: true, found: false, markedSold: false })
  }

  const target = works[idx]
  if (inferIsEdition(target)) {
    return NextResponse.json({
      ok: true,
      found: true,
      markedSold: false,
      reason: 'edition_series',
    })
  }

  if (target.sold) {
    return NextResponse.json({ ok: true, found: true, markedSold: true, alreadySold: true })
  }

  const updated = works.map((w, i) => (i === idx ? { ...w, sold: true } : w))
  await repo.saveWorks(artistSlug, updated)

  return NextResponse.json({ ok: true, found: true, markedSold: true })
}
