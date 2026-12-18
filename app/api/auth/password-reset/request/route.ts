import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requestPasswordReset } from '@/lib/auth/accounts'
import { getStorageBackend } from '@/lib/db/backend'

const RequestBodySchema = z.object({
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido.'),
})

/** Emails a reset link when the account exists; the answer is the same either way. */
export async function POST(request: Request) {
  if (getStorageBackend() !== 'postgres') {
    return NextResponse.json({ error: 'No disponible.' }, { status: 404 })
  }
  const parsed = RequestBodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' },
      { status: 400 }
    )
  }
  await requestPasswordReset(parsed.data.email)
  return NextResponse.json({ ok: true })
}
