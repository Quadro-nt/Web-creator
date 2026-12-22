'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type PasswordResetCardProps = {
  mode: 'request' | 'confirm'
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[#D4D4D8] bg-[#F9F9F9] px-3.5 py-2.5 text-sm text-[#0E0706] placeholder:text-[#71717A] focus:border-[#AF7D96] focus:outline-none focus:ring-2 focus:ring-[#AF7D96]/25'

/** Reads the reset token from the link's fragment (`#token=`). */
function readTokenFromHash(): string {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token')?.trim() ?? ''
}

/** Card to ask for a password-reset email, or to choose a new password from its link. */
export function PasswordResetCard({ mode }: PasswordResetCardProps) {
  const router = useRouter()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isRequest = mode === 'request'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (isRequest && !value.trim()) {
      setError('Ingresa tu correo electrónico.')
      return
    }
    if (!isRequest && value.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await fetch(
        isRequest ? '/api/auth/password-reset/request' : '/api/auth/password-reset/confirm',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isRequest ? { email: value.trim() } : { token: readTokenFromHash(), password: value }
          ),
        }
      )
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!response.ok || !data.ok) {
        setError(data.error ?? 'No pudimos procesar tu solicitud. Inténtalo nuevamente.')
        return
      }
      if (isRequest) {
        setSent(true)
        return
      }
      router.push('/login?notice=password_reset')
    } catch {
      setError('No pudimos conectarnos con el servidor. Inténtalo nuevamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-7 shadow-sm sm:p-9">
      <div className="mb-7">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#7A4E65]">
          Quadro Sites
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#0E0706]">
          {isRequest ? 'Recupera tu acceso' : 'Elige una nueva contraseña'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#161616]/70">
          {isRequest
            ? 'Te enviaremos un enlace para elegir una nueva contraseña.'
            : 'Al guardarla se cerrarán las sesiones abiertas en otros dispositivos.'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {sent ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          Si existe una cuenta con ese correo, te llegará un enlace en unos minutos. Revisa también la
          carpeta de spam.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="reset-value"
              className="mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-[#161616]/75"
            >
              {isRequest ? 'Correo electrónico' : 'Nueva contraseña'}
            </label>
            <input
              id="reset-value"
              name={isRequest ? 'email' : 'password'}
              type={isRequest ? 'email' : 'password'}
              required
              minLength={isRequest ? undefined : 8}
              autoComplete={isRequest ? 'email' : 'new-password'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={isRequest ? 'tu@correo.com' : 'Mínimo 8 caracteres'}
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 w-full rounded-xl bg-[#0E0706] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#2A2422] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Enviando...' : isRequest ? 'Enviar enlace' : 'Guardar contraseña'}
          </button>
        </form>
      )}

      <div className="mt-6 border-t border-[#161616]/10 pt-5 text-center text-sm">
        <Link
          href="/login"
          className="font-medium text-[#7A4E65] underline-offset-4 hover:text-[#5E3B4D] hover:underline"
        >
          Volver a iniciar sesión
        </Link>
      </div>
    </div>
  )
}
