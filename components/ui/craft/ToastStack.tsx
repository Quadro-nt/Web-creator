'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

export type ToastTone = 'success' | 'info' | 'warning' | 'error'

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
  actionLabel?: string
  onAction?: () => void
  href?: string
  durationMs?: number
}

interface ToastRecord extends ToastInput {
  id: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void
  dismissToast: (id: string) => void
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  showToast: () => {},
  dismissToast: () => {},
}

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST_CONTEXT)

const TONE_STYLES: Record<ToastTone, { border: string; accent: string; badge: string }> = {
  success: {
    border: 'border-[#BBF7D0]',
    accent: 'bg-[#1A7A4A]',
    badge: 'text-[#1A7A4A]',
  },
  info: {
    border: 'border-[#DFC8D4]',
    accent: 'bg-[#AF7D96]',
    badge: 'text-[#7A4E65]',
  },
  warning: {
    border: 'border-[#FDE68A]',
    accent: 'bg-[#92400E]',
    badge: 'text-[#92400E]',
  },
  error: {
    border: 'border-[#FECACA]',
    accent: 'bg-[#B91C1C]',
    badge: 'text-[#B91C1C]',
  },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([])
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const counterRef = useRef(0)
  const prefersReduced = useReducedMotion()

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id)
    if (existing) {
      clearTimeout(existing)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (input: ToastInput) => {
      counterRef.current += 1
      const id = `qs-toast-${counterRef.current}`
      const tone: ToastTone = input.tone ?? 'info'
      const duration = input.durationMs ?? (input.onAction || input.href ? 6000 : 4000)

      setToasts((prev) => [...prev.slice(-3), { ...input, id, tone }])

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id)
        }, duration)
        timersRef.current.set(id, timer)
      }
    },
    [dismissToast]
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    }
  }, [])

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const style = TONE_STYLES[toast.tone]
            return (
              <motion.div
                key={toast.id}
                role="status"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: prefersReduced ? 0.01 : 0.18 }}
                className={`pointer-events-auto relative overflow-hidden rounded-xl border ${style.border} bg-white px-3.5 py-3 shadow-lg`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-0 top-0 w-1 ${style.accent}`}
                />
                <div className="flex items-start justify-between gap-3 pl-1">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#0E0706]">{toast.title}</p>
                    {toast.description && (
                      <p className="mt-0.5 text-xs leading-relaxed text-[#58585F]">
                        {toast.description}
                      </p>
                    )}
                    {(toast.actionLabel && toast.onAction) || (toast.actionLabel && toast.href) ? (
                      <div className="mt-2">
                        {toast.href ? (
                          <a
                            href={toast.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => dismissToast(toast.id)}
                            className={`inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-[#F9F9F9] px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-[#F4F4F6] ${style.badge}`}
                          >
                            {toast.actionLabel}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              toast.onAction?.()
                              dismissToast(toast.id)
                            }}
                            className={`inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-[#F9F9F9] px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-[#F4F4F6] ${style.badge}`}
                          >
                            {toast.actionLabel}
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label="Cerrar notificación"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#58585F] transition-colors hover:bg-[#F4F4F6] hover:text-[#0E0706]"
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M18 6 6 18" />
                      <path d="m6 6 12 12" />
                    </svg>
                  </button>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext)
}
