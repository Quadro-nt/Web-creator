'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type AuthFormCardProps = {
  mode: 'login' | 'signup'
  initialTemplate?: string
  initialError?: string
  initialNotice?: string
}

function translateInitialError(errorCode?: string): string | null {
  if (!errorCode) return null
  if (errorCode === 'legacy_token_deprecated') {
    return 'El acceso con enlace de token fue retirado por seguridad. Inicia sesión con tu cuenta para abrir tu estudio.'
  }
  if (errorCode === 'sso_failed') {
    return 'No pudimos validar tu sesión de Quadro. Inicia sesión con tu correo para continuar.'
  }
  if (errorCode === 'verify_failed') {
    return 'El enlace de confirmación no es válido o ya venció. Inicia sesión y te enviaremos uno nuevo.'
  }
  return 'No pudimos completar el acceso. Inténtalo nuevamente.'
}

function translateInitialNotice(noticeCode?: string): string | null {
  if (noticeCode === 'verified') return 'Tu correo quedó confirmado. Ya puedes iniciar sesión.'
  if (noticeCode === 'password_reset') return 'Tu contraseña se actualizó. Inicia sesión con la nueva.'
  return null
}

/** Editorial authentication card for email/password login or signup. */
export function AuthFormCard({
  mode,
  initialTemplate,
  initialError,
  initialNotice,
}: AuthFormCardProps) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(() => translateInitialError(initialError))
  const [errorField, setErrorField] = useState<'email' | 'password' | 'both' | null>(() =>
    initialError ? 'both' : null
  )
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(() =>
    translateInitialNotice(initialNotice)
  )
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isSignup = mode === 'signup'

  const emailInvalid = Boolean(error && (errorField === 'email' || errorField === 'both'))
  const passwordInvalid = Boolean(error && (errorField === 'password' || errorField === 'both'))
  const passwordDescribedBy =
    [isSignup ? 'auth-password-help' : null, passwordInvalid ? 'auth-form-error' : null]
      .filter(Boolean)
      .join(' ') || undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setErrorField(null)
    setConfirmationMessage(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Ingresa tu correo electrónico.')
      setErrorField('email')
      return
    }
    if (isSignup && password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      setErrorField('password')
      return
    }
    if (!isSignup && !password) {
      setError('Ingresa tu contraseña.')
      setErrorField('password')
      return
    }

    setIsSubmitting(true)
    try {
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login'
      const payload =
        isSignup && initialTemplate
          ? { email: trimmedEmail, password, template: initialTemplate }
          : { email: trimmedEmail, password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        needsEmailConfirmation?: boolean
        redirectTo?: string
      }

      if (!response.ok || !data.ok) {
        setError(data.error ?? 'No pudimos procesar tu solicitud. Inténtalo nuevamente.')
        setErrorField('both')
        return
      }

      if (data.needsEmailConfirmation) {
        setConfirmationMessage(
          'Revisa tu correo electrónico para confirmar tu cuenta y continuar con la creación de tu sitio.'
        )
        setPassword('')
        return
      }

      router.push(data.redirectTo || '/onboarding')
      router.refresh()
    } catch {
      setError('No pudimos conectarnos con el servidor. Inténtalo nuevamente.')
      setErrorField('both')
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
          {isSignup ? 'Crea tu espacio editorial' : 'Bienvenido de vuelta'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#161616]/70">
          {isSignup
            ? 'Publica tu portafolio artístico y recibe consultas directas en minutos.'
            : 'Ingresa a tu estudio para editar obras, textos y publicar cambios.'}
        </p>
      </div>

      {error && (
        <div
          id="auth-form-error"
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {confirmationMessage && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {confirmationMessage}
        </div>
      )}

      <div className="mb-5">
        <a
          href={`https://quadro-nt.com/api/sso/sites_handoff.php?next=${encodeURIComponent(isSignup ? '/onboarding' : '/studio')}`}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DFC8D4] bg-[#F7F1F4] px-4 py-2.5 text-sm font-semibold text-[#0E0706] transition hover:border-[#AF7D96] hover:bg-[#EFE4EA]"
        >
          <span>Continuar con tu cuenta de Qatalog</span>
          <span aria-hidden="true">→</span>
        </a>
        <div className="mt-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-[#71717A]">
          <span className="h-px flex-1 bg-[#E4E4E7]" />
          <span>o con correo y contraseña</span>
          <span className="h-px flex-1 bg-[#E4E4E7]" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="auth-email"
            className="mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-[#161616]/75"
          >
            Correo electrónico
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={emailInvalid}
            aria-describedby={emailInvalid ? 'auth-form-error' : undefined}
            placeholder="tu@correo.com"
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F9F9F9] px-3.5 py-2.5 text-sm text-[#0E0706] placeholder:text-[#71717A] focus:border-[#AF7D96] focus:outline-none focus:ring-2 focus:ring-[#AF7D96]/25"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-[#161616]/75"
          >
            Contraseña
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            required
            minLength={isSignup ? 8 : undefined}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={passwordInvalid}
            aria-describedby={passwordDescribedBy}
            placeholder={isSignup ? 'Mínimo 8 caracteres' : '••••••••'}
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F9F9F9] px-3.5 py-2.5 text-sm text-[#0E0706] placeholder:text-[#71717A] focus:border-[#AF7D96] focus:outline-none focus:ring-2 focus:ring-[#AF7D96]/25"
          />
          {isSignup ? (
            <p id="auth-password-help" className="mt-1.5 text-xs text-[#161616]/60">
              Usa al menos 8 caracteres para proteger tu estudio.
            </p>
          ) : (
            <p className="mt-1.5 text-right text-xs">
              <Link
                href="/recuperar"
                className="font-medium text-[#7A4E65] underline-offset-4 hover:text-[#5E3B4D] hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full rounded-xl bg-[#0E0706] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#2A2422] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? isSignup
              ? 'Creando cuenta...'
              : 'Iniciando sesión...'
            : isSignup
              ? 'Crear cuenta'
              : 'Iniciar sesión'}
        </button>
      </form>

      <div className="mt-6 space-y-3 border-t border-[#161616]/10 pt-5 text-center text-sm">
        <p className="text-[#161616]/70">
          {isSignup ? (
            <>
              ¿Ya tienes cuenta?{' '}
              <Link
                href="/login"
                className="font-medium text-[#7A4E65] underline-offset-4 hover:text-[#5E3B4D] hover:underline"
              >
                Iniciar sesión
              </Link>
            </>
          ) : (
            <>
              ¿Aún no tienes cuenta?{' '}
              <Link
                href={
                  initialTemplate
                    ? `/signup?template=${encodeURIComponent(initialTemplate)}`
                    : '/signup'
                }
                className="font-medium text-[#7A4E65] underline-offset-4 hover:text-[#5E3B4D] hover:underline"
              >
                Crear cuenta
              </Link>
            </>
          )}
        </p>

        <div className="flex items-center justify-center gap-4">
          <Link
            href="/"
            className="inline-block text-xs font-medium text-[#161616]/60 transition hover:text-[#161616]"
          >
            ← Volver al inicio
          </Link>
          <a
            href="https://quadro-nt.com/entrar-como"
            rel="noopener noreferrer"
            className="inline-block text-xs font-medium text-[#161616]/60 transition hover:text-[#161616]"
          >
            Cambiar espacio
          </a>
        </div>
      </div>
    </div>
  )
}
