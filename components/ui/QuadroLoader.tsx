'use client'

import { useEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export interface QuadroLoaderProps {
  /** Primary status message shown under or beside the Q */
  message?: string
  /** Optional secondary helper text */
  submessage?: string
  /** Size preset: sm (inline chat), md (card), lg (canvas overlay) */
  size?: 'sm' | 'md' | 'lg'
  /** Layout orientation: stacked (centered vertical) or inline (horizontal row) */
  layout?: 'stacked' | 'inline'
  /** Optional cancel callback shown as a subtle secondary button */
  onCancel?: () => void
  /** Path to the official Quadro Q PNG mark */
  logoSrc?: string
  /** Pigment palette sweeping across the Q from left to right */
  colors?: string[]
  /** Optional test id */
  testId?: string
}

const DEFAULT_LOGO_SRC = '/brand/q-mark-black.png'

// Official Quadro gallery pigments over warm paper #FEFCFB
const DEFAULT_PIGMENTS = [
  '#0D0D0D', // Tinta Quadro
  '#C24B34', // Terracota / Bermellón mineral
  '#1E4E79', // Azul cobalto profundo
  '#2D5D4B', // Verde óxido
  '#B67E32', // Ocre siena
]

const ORGANIC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 84,
  lg: 132,
}

interface MaskBounds {
  minX: number
  maxX: number
  centerOffsetX: number
  aspectRatio: number
}

// Actual dimensions of /brand/q-mark-black.png (471 x 485 RGBA)
const DEFAULT_BOUNDS: MaskBounds = {
  minX: 0,
  maxX: 1,
  centerOffsetX: 0,
  aspectRatio: 471 / 485,
}

function easeInOutFluid(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * Official Quadro animated Q loading mark.
 * Preserves the exact PNG silhouette of /brand/q-mark-black.png via CSS mask-image
 * while a 60fps organic fluid wave of gallery pigments sweeps across the letterform.
 */
export function QuadroLoader({
  message,
  submessage,
  size = 'lg',
  layout = 'stacked',
  onCancel,
  logoSrc = DEFAULT_LOGO_SRC,
  colors = DEFAULT_PIGMENTS,
  testId = 'quadro-q-loader',
}: QuadroLoaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const boundsRef = useRef<MaskBounds>(DEFAULT_BOUNDS)
  const [bounds, setBounds] = useState<MaskBounds>(DEFAULT_BOUNDS)
  const [imageError, setImageError] = useState(false)

  const palette = colors.length >= 2 ? colors : DEFAULT_PIGMENTS
  const widthPx = SIZE_PX[size]

  const handleImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (!img.naturalWidth || !img.naturalHeight) return
    const aspectRatio = img.naturalWidth / img.naturalHeight

    try {
      const sampleW = 96
      const sampleH = Math.max(1, Math.round(sampleW / aspectRatio))
      const probe = document.createElement('canvas')
      probe.width = sampleW
      probe.height = sampleH
      const ctx = probe.getContext?.('2d', { willReadFrequently: true })
      if (!ctx) return

      ctx.drawImage(img, 0, 0, sampleW, sampleH)
      const { data } = ctx.getImageData(0, 0, sampleW, sampleH)

      let minX = sampleW
      let maxX = 0
      for (let y = 0; y < sampleH; y++) {
        for (let x = 0; x < sampleW; x++) {
          const alpha = data[(y * sampleW + x) * 4 + 3]
          if (alpha > 16) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
          }
        }
      }

      if (maxX > minX) {
        const normMinX = minX / sampleW
        const normMaxX = (maxX + 1) / sampleW
        const visualCenter = (normMinX + normMaxX) / 2
        const nextBounds: MaskBounds = {
          minX: normMinX,
          maxX: normMaxX,
          centerOffsetX: 0.5 - visualCenter,
          aspectRatio,
        }
        boundsRef.current = nextBounds
        setBounds(nextBounds)
      }
    } catch {
      // Keep default bounds when canvas sampling is unavailable
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof canvas.getContext !== 'function') return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      return
    }
    if (!ctx) return

    const width = size === 'sm' ? 120 : 360
    const height = Math.round(width / boundsRef.current.aspectRatio)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (prefersReducedMotion) {
      ctx.fillStyle = palette[0]
      ctx.fillRect(0, 0, width, height)
      return
    }

    let rafId = 0
    const startTime = performance.now()
    const sweepDuration = 1900
    const restDuration = 420
    const cycleDuration = sweepDuration + restDuration

    const drawFluidWave = (
      frontX: number,
      timeSec: number,
      amplitude: number,
      phaseOffset: number,
      fillStyle: string | CanvasGradient,
      globalAlpha = 1
    ) => {
      if (!ctx) return
      ctx.save()
      ctx.globalAlpha = globalAlpha
      ctx.beginPath()
      ctx.moveTo(-40, -10)

      const steps = 36
      for (let i = 0; i <= steps; i++) {
        const ratio = i / steps
        const y = -10 + ratio * (height + 20)
        const wavePrimary =
          Math.sin(ratio * Math.PI * 2.45 - timeSec * 4.1 + phaseOffset) * amplitude
        const waveSecondary =
          Math.sin(ratio * Math.PI * 5.2 + timeSec * 2.85 + phaseOffset * 1.4) * (amplitude * 0.34)
        const crestTilt = (ratio - 0.5) * amplitude * 0.42
        const x = frontX + wavePrimary + waveSecondary - crestTilt
        ctx.lineTo(x, y)
      }

      ctx.lineTo(-40, height + 10)
      ctx.closePath()
      ctx.fillStyle = fillStyle
      ctx.fill()
      ctx.restore()
    }

    const render = (now: number) => {
      if (!ctx) return
      const elapsed = now - startTime
      const totalCycles = Math.floor(elapsed / cycleDuration)
      const localTime = elapsed % cycleDuration

      const currentIndex = totalCycles % palette.length
      const nextIndex = (totalCycles + 1) % palette.length
      const currentColor = palette[currentIndex]
      const nextColor = palette[nextIndex]

      const timeSec = elapsed / 1000
      const { minX, maxX } = boundsRef.current

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = currentColor
      ctx.fillRect(0, 0, width, height)

      if (localTime < sweepDuration) {
        const rawProgress = localTime / sweepDuration
        const eased = easeInOutFluid(rawProgress)
        const envelope = Math.sin(rawProgress * Math.PI)
        const waveAmp = (size === 'sm' ? 2.5 : 5) + envelope * (size === 'sm' ? 9 : 18)

        const padLeft = width * 0.11
        const padRight = width * 0.12
        const startX = minX * width - padLeft
        const endX = maxX * width + padRight
        const frontX = startX + eased * (endX - startX)

        // Leading wet halo
        drawFluidWave(frontX + 14 * envelope + 3, timeSec, waveAmp * 1.15, 0.85, nextColor, 0.32)

        // Primary pigment wave left -> right
        drawFluidWave(frontX, timeSec, waveAmp, 0, nextColor, 1)

        // Subtle luminous sheen on crest
        const sheenGrad = ctx.createLinearGradient(frontX - 32, 0, frontX + 16, 0)
        sheenGrad.addColorStop(0, 'rgba(254, 252, 251, 0)')
        sheenGrad.addColorStop(0.68, 'rgba(254, 252, 251, 0.18)')
        sheenGrad.addColorStop(1, 'rgba(254, 252, 251, 0)')
        drawFluidWave(frontX + 2, timeSec, waveAmp, 0, sheenGrad, envelope * 0.9)
      } else {
        ctx.fillStyle = nextColor
        ctx.fillRect(0, 0, width, height)
      }

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)
    return () => window.cancelAnimationFrame(rafId)
  }, [palette, prefersReducedMotion, bounds.aspectRatio, size])

  const maskStyle: CSSProperties = {
    WebkitMaskImage: `url("${logoSrc}")`,
    maskImage: `url("${logoSrc}")`,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
  }

  const markNode = (
    <div
      style={{
        transform: `translateX(${bounds.centerOffsetX * 100}%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <motion.div
        animate={
          prefersReducedMotion
            ? undefined
            : {
                y: size === 'sm' ? [1, -1.5, 1] : [2, -2.5, 2],
                scale: [0.992, 1.01, 0.992],
              }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : {
                duration: 4.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }
        }
        style={{
          position: 'relative',
          width: `${widthPx}px`,
          aspectRatio: `${bounds.aspectRatio}`,
        }}
      >
        {!imageError ? (
          <>
            <img
              src={logoSrc}
              alt="Quadro cargando"
              draggable={false}
              onLoad={handleImageLoad}
              onError={() => setImageError(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                pointerEvents: 'none',
                opacity: prefersReducedMotion ? 1 : 0,
                display: 'block',
              }}
            />
            {!prefersReducedMotion && (
              <div
                aria-hidden="true"
                style={{
                  ...maskStyle,
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                }}
              >
                <canvas
                  ref={canvasRef}
                  style={{ width: '100%', height: '100%', display: 'block' }}
                />
              </div>
            )}
          </>
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'Georgia, serif',
              fontSize: size === 'sm' ? '1.35rem' : '3rem',
              color: '#0D0D0D',
            }}
          >
            Q
          </div>
        )}
      </motion.div>
    </div>
  )

  if (layout === 'inline') {
    return (
      <div
        data-testid={testId}
        role="status"
        aria-live="polite"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          color: '#0D0D0D',
        }}
      >
        {markNode}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem', minWidth: 0 }}>
          {message && (
            <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0E0706' }}>
              {message}
            </span>
          )}
          {submessage && (
            <span style={{ fontSize: '0.68rem', color: '#58585F' }}>{submessage}</span>
          )}
        </div>
      </div>
    )
  }

  return (
    <motion.div
      data-testid={testId}
      role="status"
      aria-live="polite"
      aria-label={message || 'Quadro diseñando'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.15 : 0.4, ease: ORGANIC_EASE }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        color: '#0D0D0D',
        userSelect: 'none',
        padding: '1.5rem',
      }}
    >
      {markNode}

      {message && (
        <p
          style={{
            margin: '1.15rem 0 0',
            maxWidth: '22rem',
            fontFamily: "var(--font-playfair-display), 'Playfair Display', Georgia, serif",
            fontSize: '1.08rem',
            fontStyle: 'italic',
            letterSpacing: '0.01em',
            color: '#0D0D0D',
          }}
        >
          {message}
        </p>
      )}

      {submessage && (
        <p
          style={{
            margin: '0.35rem 0 0',
            maxWidth: '24rem',
            fontSize: '0.76rem',
            color: '#58585F',
          }}
        >
          {submessage}
        </p>
      )}

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          style={{
            marginTop: '1rem',
            padding: '0.38rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid #D4D4D8',
            background: '#FFFFFF',
            color: '#0E0706',
            fontSize: '0.74rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Cancelar solicitud
        </button>
      )}
    </motion.div>
  )
}

export default QuadroLoader
