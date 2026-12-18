import { NextResponse } from 'next/server'
import { z } from 'zod'
import { resetPassword } from '@/lib/auth/accounts'
import { getStorageBackend } from '@/lib/db/backend'

const ConfirmBodySchema = z.object({
  token: z.string().min(1, 'El enlace no es válido.'),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128, 'La contraseña no puede superar los 128 caracteres.'),
})

/** Sets a new password from a reset link; every existing session ends. */
export async function POST(request: Request) {
  if (getStorageBackend() !== 'postgres') {
    return NextResponse.json({ error: 'No disponible.' }, { status: 404 })
  }
  const parsed = ConfirmBodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' },
      { status: 400 }
    )
  }
  const ok = await resetPassword(parsed.data.token, parsed.data.password)
  if (!ok) {
    return NextResponse.json(
      { error: 'El enlace no es válido o ya venció. Pide uno nuevo.' },
      { status: 400 }
    )
  }
  return NextResponse.json({ ok: true })
}
