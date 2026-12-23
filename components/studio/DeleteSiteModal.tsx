'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useModalAccessibility } from '@/components/editor/useModalAccessibility'
import type { ArtistSummary } from '@/lib/onboarding/artist-onboarding'

export const HOLD_TO_DELETE_MS = 3000
export const SHATTER_ANIMATION_MS = 480

type ShatterShard = {
  id: string
  clipPath: string
  dx: string
  dy: string
  rot: string
  tone: string
}

const SHATTER_SHARDS: ShatterShard[] = [
  {
    id: 's1',
    clipPath: 'polygon(0% 0%, 26% 0%, 19% 54%, 0% 42%)',
    dx: '-34px',
    dy: '-22px',
    rot: '-26deg',
    tone: '#B91C1C',
  },
  {
    id: 's2',
    clipPath: 'polygon(26% 0%, 52% 0%, 44% 48%, 19% 54%)',
    dx: '-12px',
    dy: '-30px',
    rot: '-14deg',
    tone: '#DC2626',
  },
  {
    id: 's3',
    clipPath: 'polygon(52% 0%, 78% 0%, 71% 52%, 44% 48%)',
    dx: '14px',
    dy: '-28px',
    rot: '16deg',
    tone: '#991B1B',
  },
  {
    id: 's4',
    clipPath: 'polygon(78% 0%, 100% 0%, 100% 46%, 71% 52%)',
    dx: '36px',
    dy: '-20px',
    rot: '28deg',
    tone: '#B91C1C',
  },
  {
    id: 's5',
    clipPath: 'polygon(0% 42%, 19% 54%, 29% 100%, 0% 100%)',
    dx: '-32px',
    dy: '34px',
    rot: '-22deg',
    tone: '#991B1B',
  },
  {
    id: 's6',
    clipPath: 'polygon(19% 54%, 44% 48%, 55% 100%, 29% 100%)',
    dx: '-8px',
    dy: '42px',
    rot: '12deg',
    tone: '#DC2626',
  },
  {
    id: 's7',
    clipPath: 'polygon(44% 48%, 71% 52%, 81% 100%, 55% 100%)',
    dx: '12px',
    dy: '40px',
    rot: '-15deg',
    tone: '#B91C1C',
  },
  {
    id: 's8',
    clipPath: 'polygon(71% 52%, 100% 46%, 100% 100%, 81% 100%)',
    dx: '34px',
    dy: '32px',
    rot: '25deg',
    tone: '#7F1D1D',
  },
]

export type DeleteSiteModalProps = {
  artist: ArtistSummary | null
  isDeleting?: boolean
  error?: string | null
  onCancel: () => void
  onConfirm: (confirmSlug: string) => Promise<void> | void
}

/**
 * Confirmation modal requiring a continuous 3-second hold on the delete button,
 * breaking/shattering the button as tactile confirmation before permanent deletion.
 */
export function DeleteSiteModal({
  artist,
  isDeleting = false,
  error = null,
  onCancel,
  onConfirm,
}: DeleteSiteModalProps) {
  const [holdState, setHoldState] = useState<'idle' | 'holding' | 'shattered'>('idle')
  const [progress, setProgress] = useState(0)
  const [earlyReleaseHint, setEarlyReleaseHint] = useState(false)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const holdButtonRef = useRef<HTMLButtonElement | null>(null)
  const holdStartRef = useRef<number | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const shatterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const completedRef = useRef(false)

  const titleId = useId()
  const hintId = useId()

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (shatterTimerRef.current !== null) {
      clearTimeout(shatterTimerRef.current)
      shatterTimerRef.current = null
    }
  }, [])

  // Reset state cleanly whenever the target artist changes or modal closes
  useEffect(() => {
    clearTimers()
    holdStartRef.current = null
    completedRef.current = false
    setHoldState('idle')
    setProgress(0)
    setEarlyReleaseHint(false)
  }, [artist?.slug, clearTimers])

  // If the server returned an error after shatter, restore the button so the user can retry
  useEffect(() => {
    if (error && holdState === 'shattered' && !isDeleting) {
      completedRef.current = false
      setHoldState('idle')
      setProgress(0)
    }
  }, [error, holdState, isDeleting])

  useEffect(() => {
    return () => {
      clearTimers()
    }
  }, [clearTimers])

  const busy = isDeleting || holdState === 'shattered'

  useModalAccessibility({
    isOpen: Boolean(artist),
    onClose: () => {
      if (!busy) onCancel()
    },
    containerRef,
    initialFocusRef: holdButtonRef,
  })

  const cancelHold = useCallback(
    (showHint: boolean) => {
      if (completedRef.current || holdStartRef.current === null) return
      clearTimers()
      const elapsed = Date.now() - holdStartRef.current
      holdStartRef.current = null
      setHoldState('idle')
      setProgress(0)
      if (showHint && elapsed >= 120) {
        setEarlyReleaseHint(true)
      }
    },
    [clearTimers]
  )

  const triggerShatterAndConfirm = useCallback(
    (slug: string) => {
      if (completedRef.current) return
      completedRef.current = true
      clearTimers()
      holdStartRef.current = null
      setProgress(1)
      setHoldState('shattered')
      setEarlyReleaseHint(false)

      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      const delay = reducedMotion ? 0 : SHATTER_ANIMATION_MS
      if (delay === 0) {
        void onConfirm(slug)
        return
      }
      shatterTimerRef.current = setTimeout(() => {
        shatterTimerRef.current = null
        void onConfirm(slug)
      }, delay)
    },
    [clearTimers, onConfirm]
  )

  const startHold = useCallback(() => {
    if (!artist || busy || completedRef.current || holdStartRef.current !== null) return
    setEarlyReleaseHint(false)
    holdStartRef.current = Date.now()
    setHoldState('holding')
    setProgress(0)

    const targetSlug = artist.slug
    intervalRef.current = setInterval(() => {
      if (holdStartRef.current === null) return
      const elapsed = Date.now() - holdStartRef.current
      const ratio = Math.min(1, elapsed / HOLD_TO_DELETE_MS)
      setProgress(ratio)
      if (elapsed >= HOLD_TO_DELETE_MS) {
        triggerShatterAndConfirm(targetSlug)
      }
    }, 30)
  }, [artist, busy, triggerShatterAndConfirm])

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    startHold()
  }

  const handlePointerEnd = () => {
    cancelHold(true)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) {
        startHold()
      }
    }
  }

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      cancelHold(true)
    }
  }

  if (!artist) return null

  const title = artist.displayName?.trim() || artist.slug
  const remainingSeconds = Math.max(0, (HOLD_TO_DELETE_MS * (1 - progress)) / 1000)
  const isShaking = holdState === 'holding' && progress > 0.58
  const crackOpacity = holdState === 'holding' ? Math.max(0, (progress - 0.35) / 0.65) : 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E0706]/50 px-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel()
        }
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-6 text-[#0E0706] shadow-xl"
      >
        <h2 id={titleId} className="font-serif text-xl font-normal text-[#161616]">
          Borrar sitio
        </h2>

        <p className="mt-3 text-sm text-[#161616]/85">
          Vas a borrar permanentemente:
        </p>
        <p className="mt-1 rounded-lg border border-[#161616]/12 bg-white px-3 py-2 text-sm font-medium text-[#161616]">
          {title} ({artist.slug}.quadro-nt.com)
        </p>

        <p className="mt-3 text-xs leading-relaxed text-[#161616]/75">
          Se eliminan: configuración publicada, borrador, obras, suscriptores al newsletter y logs de IA. Las imágenes quedan en almacenamiento pero no son accesibles desde la app.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {error}
          </div>
        )}

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="rounded-lg border border-[#161616]/20 bg-white px-4 py-2.5 text-xs font-medium text-[#161616] transition hover:border-[#161616]/40 disabled:opacity-50"
            >
              Cancelar
            </button>

            <div className="relative min-w-[205px]">
              {holdState === 'shattered' ? (
                <div
                  data-testid="delete-button-shattered"
                  data-state="shattered"
                  aria-live="assertive"
                  className="relative flex h-10 w-full items-center justify-center overflow-visible rounded-lg"
                >
                  <span
                    aria-hidden="true"
                    className="qs-shatter-flash pointer-events-none absolute inset-0 rounded-lg bg-red-500/45"
                  />
                  {SHATTER_SHARDS.map((shard) => {
                    const style = {
                      clipPath: shard.clipPath,
                      backgroundColor: shard.tone,
                      '--shard-dx': shard.dx,
                      '--shard-dy': shard.dy,
                      '--shard-rot': shard.rot,
                    } as CSSProperties
                    return (
                      <span
                        key={shard.id}
                        aria-hidden="true"
                        className="qs-shard pointer-events-none absolute inset-0 rounded-lg"
                        style={style}
                      />
                    )
                  })}
                  <span className="relative z-10 text-xs font-semibold text-red-700">
                    {isDeleting ? 'Borrando sitio…' : 'Confirmado · Borrando…'}
                  </span>
                </div>
              ) : (
                <button
                  ref={holdButtonRef}
                  type="button"
                  data-testid="hold-delete-button"
                  data-state={holdState}
                  aria-label="Mantén 3 segundos para borrar sitio"
                  aria-describedby={hintId}
                  disabled={isDeleting}
                  onPointerDown={handlePointerDown}
                  onPointerUp={handlePointerEnd}
                  onPointerLeave={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleKeyUp}
                  onBlur={() => cancelHold(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className={[
                    'relative flex h-10 w-full select-none touch-none items-center justify-center overflow-hidden rounded-lg border px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/40 disabled:cursor-not-allowed disabled:opacity-50',
                    holdState === 'holding'
                      ? 'border-red-900 bg-red-950/90 text-white shadow-inner'
                      : 'border-red-700 bg-red-50 text-red-800 hover:bg-red-100',
                    isShaking ? 'qs-hold-shake' : '',
                  ].join(' ')}
                >
                  {/* Sweeping 0 -> 100% destructive fill */}
                  <span
                    aria-hidden="true"
                    data-testid="hold-delete-progress"
                    className="pointer-events-none absolute inset-y-0 left-0 bg-red-700 transition-[width] duration-75 ease-linear"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />

                  {/* Fracture crack lines emerging as tension builds */}
                  {crackOpacity > 0 && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 200 40"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      style={{ opacity: crackOpacity }}
                    >
                      <path
                        d="M42 0 L52 17 L44 26 L56 40 M104 0 L95 15 L108 24 L98 40 M156 0 L147 19 L161 40 M0 20 L38 22 L52 17 L95 15 L147 19 L200 17"
                        fill="none"
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}

                  <span className="relative z-10 flex items-center gap-1.5">
                    {holdState === 'holding'
                      ? `Mantén… ${remainingSeconds.toFixed(1)}s`
                      : 'Mantén 3s para borrar'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <p
            id={hintId}
            aria-live="polite"
            className={`text-right text-[11px] ${
              earlyReleaseHint ? 'font-medium text-red-700' : 'text-[#161616]/60'
            }`}
          >
            {earlyReleaseHint
              ? 'Soltaste antes de completar los 3 segundos. Mantén presionado hasta que se rompa.'
              : 'Mantén presionado el botón durante 3 segundos para confirmar.'}
          </p>
        </div>
      </div>
    </div>
  )
}
