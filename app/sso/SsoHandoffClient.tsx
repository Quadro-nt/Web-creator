'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type SsoHandoffClientProps = {
  nextPath: string
  qatalogUrl: string
  hubUrl: string
}

type HandoffState = 'idle' | 'exchanging' | 'error'

function extractSsoTokens(): { accessToken: string; refreshToken?: string } | null {
  if (typeof window === 'undefined') return null

  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash
  const hashParams = new URLSearchParams(rawHash)
  const searchParams = new URLSearchParams(window.location.search)

  const accessToken =
    hashParams.get('access_token')?.trim() || searchParams.get('sso_token')?.trim() || ''
  if (!accessToken) return null

  const refreshToken = hashParams.get('refresh_token')?.trim() || undefined
  return { accessToken, refreshToken }
}

/** Client handoff for Quadro SSO tokens via URL hash/query, with Atelier fallback UI. */
export function SsoHandoffClient({
  nextPath,
  qatalogUrl,
  hubUrl,
}: SsoHandoffClientProps) {
  const router = useRouter()
  const routerRef = useRef(router)
  routerRef.current = router
  const exchangedRef = useRef(false)
  const [state, setState] = useState<HandoffState>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const googleHref = `/api/auth/oauth/google?next=${encodeURIComponent(nextPath)}`
  const loginHref = `/login?next=${encodeURIComponent(nextPath)}`
  const switchSpaceHref = `${hubUrl.replace(/\/+$/, '')}/entrar-como`

  useEffect(() => {
    if (exchangedRef.current) return
    const tokens = extractSsoTokens()
    if (!tokens) return

    exchangedRef.current = true
    window.history.replaceState({}, document.title, '/sso')
    setState('exchanging')
    setErrorMessage(null)

    async function exchangeSession(accessToken: string, refreshToken?: string) {
      try {
        const response = await fetch('/api/auth/sso-exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: accessToken,
            ...(refreshToken ? { refresh_token: refreshToken } : {}),
            next: nextPath,
          }),
        })

        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean
          redirectTo?: string
          error?: string
        }

        if (!response.ok || !data.ok) {
          setState('error')
          setErrorMessage(
            data.error ||
              'No pudimos validar tu sesión de Quadro. Continúa con tu cuenta de Google para entrar a tu estudio.'
          )
          return
        }

        routerRef.current.replace(data.redirectTo || '/studio')
        routerRef.current.refresh()
      } catch {
        setState('error')
        setErrorMessage(
          'No pudimos conectarnos para validar tu sesión de Quadro. Intenta continuar con Google.'
        )
      }
    }

    void exchangeSession(tokens.accessToken, tokens.refreshToken)
  }, [nextPath])

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#161616]/12 bg-[#FAF8F5] p-7 text-[#161616] shadow-sm sm:p-9">
      <div className="mb-6">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#9A5220]">
          Quadro Sites
        </p>
        <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#161616]">
          {state === 'exchanging' ? 'Abriendo tu estudio' : 'Acceso con cuenta Quadro'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#161616]/75">
          {state === 'exchanging'
            ? 'Estamos validando tu sesión desde Quadro para llevarte directo a tu espacio editorial.'
            : 'Continúa con tu cuenta Quadro para editar tu portafolio, obras y publicaciones.'}
        </p>
      </div>

      {state === 'exchanging' && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-[#161616]/15 bg-white/80 px-4 py-3 text-sm text-[#161616]"
        >
          Validando sesión segura...
        </div>
      )}

      {state === 'error' && errorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMessage}
        </div>
      )}

      <div className="space-y-3">
        <a
          href={googleHref}
          className="flex w-full items-center justify-center rounded-xl bg-[#161616] px-4 py-2.5 text-sm font-medium text-[#FAF8F5] transition hover:bg-[#9A5220]"
        >
          Continuar con cuenta Quadro (Google)
        </a>

        <Link
          href={loginHref}
          className="flex w-full items-center justify-center rounded-xl border border-[#161616]/20 bg-white px-4 py-2.5 text-sm font-medium text-[#161616] transition hover:border-[#161616]/40 hover:bg-[#161616]/[0.03]"
        >
          Ingresar con correo
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#161616]/12 pt-5 text-xs">
        <a
          href={qatalogUrl}
          rel="noopener noreferrer"
          className="font-medium text-[#9A5220] underline-offset-4 transition hover:text-[#7E4118] hover:underline"
        >
          ← Volver a Qatalog
        </a>
        <a
          href={switchSpaceHref}
          rel="noopener noreferrer"
          className="font-medium text-[#161616]/75 underline-offset-4 transition hover:text-[#161616] hover:underline"
        >
          Cambiar espacio
        </a>
      </div>
    </div>
  )
}
