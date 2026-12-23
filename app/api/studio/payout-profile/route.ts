import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSessionUserFromCookies } from '@/lib/auth/session'
import {
  getArtistPayoutAndSales,
  saveArtistPayoutProfile,
} from '@/lib/checkout/sites-checkout'

const SaveSchema = z.object({
  payout_method: z.enum(['bank_transfer', 'yape_plin']),
  bank_name: z.string().max(80).default(''),
  account_number: z.string().max(60).default(''),
  cci: z.string().max(40).default(''),
  wallet_phone: z.string().max(30).default(''),
  account_holder_name: z.string().trim().min(2).max(120),
  document_type: z.enum(['DNI', 'RUC', 'CE', 'PASAPORTE']).default('DNI'),
  document_number: z.string().trim().min(6).max(30),
})

export async function GET() {
  const user = await getSessionUserFromCookies(await cookies())
  if (!user?.email) {
    return NextResponse.json({ ok: false, error: 'No autenticado' }, { status: 401 })
  }

  try {
    const data = await getArtistPayoutAndSales(user.email)
    return NextResponse.json({ ok: true, ...data })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'No pudimos cargar tu cuenta de cobro',
      },
      { status: 502 }
    )
  }
}

export async function POST(request: Request) {
  const user = await getSessionUserFromCookies(await cookies())
  if (!user?.email) {
    return NextResponse.json({ ok: false, error: 'No autenticado' }, { status: 401 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = SaveSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Completa el titular, documento y cuenta o celular Yape/Plin.' },
      { status: 400 }
    )
  }

  try {
    const data = await saveArtistPayoutProfile(user.email, parsed.data)
    return NextResponse.json({ ok: true, ...data })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'No pudimos guardar tu cuenta de cobro',
      },
      { status: 400 }
    )
  }
}
