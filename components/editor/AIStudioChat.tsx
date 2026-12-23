'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SectionConfig, SiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { SECTION_TYPE_LABELS } from '@/app/editor/[token]/EditorConfig'
import QuadroLoader from '@/components/ui/QuadroLoader'
import {
  STUDIO_COLORS,
  studioCardStyle,
  studioPrimaryBtn,
  studioSecondaryBtn,
  studioTextareaStyle,
} from './studio-styles'

const THINKING_PHASES = [
  'Analizando tu pedido y catálogo…',
  'Diseñando estructura, tipografía y pestañas…',
  'Redactando contenido curatorial…',
  'Armando la vista previa en el lienzo…',
]

type ChatMessage = {
  id: string
  role: 'assistant' | 'user'
  text: string
  highlights?: string[]
  providerLabel?: string
}

type Props = {
  currentConfig: SiteConfig
  previewConfig?: SiteConfig | null
  works: Artwork[]
  artistSlug: string
  editorToken?: string
  selectedSectionId?: string | null
  selectedSection?: SectionConfig | null
  onApply: (config: SiteConfig) => void
  onPreviewChange?: (previewConfig: SiteConfig | null) => void
  onThinkingChange?: (state: { active: boolean; message: string; cancel: () => void }) => void
}

const STARTER_BLUEPRINTS: Array<{ label: string; prompt: string }> = [
  {
    label: '✨ Armar mi web completa desde 0',
    prompt: 'Ármame mi web completa desde cero estilo Viewing Room de galería con mis obras, bio larga y exposiciones',
  },
  {
    label: '📝 Redactar biografía curatorial larga',
    prompt: 'Escribe una biografía curatorial extensa y statement artístico a partir de mis obras',
  },
  {
    label: '🏛️ Activar Exposiciones y Prensa',
    prompt: 'Agrega y organiza mi sección de exposiciones en línea de tiempo y prensa',
  },
  {
    label: '🌙 Galería nocturna inmersiva',
    prompt: 'Transforma el sitio en una galería oscura inmersiva con 2 columnas grandes y precios bajo consulta',
  },
  {
    label: '💻 Generar Front HTML propio (estilo Cargo)',
    prompt: 'Genera un Front HTML desde cero estilo Cargo conectado a mis obras de Qatalog',
  },
]

export default function AIStudioChat({
  currentConfig,
  previewConfig,
  works,
  artistSlug,
  editorToken,
  selectedSectionId,
  selectedSection,
  onApply,
  onPreviewChange,
  onThinkingChange,
}: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text:
        works.length > 0
          ? `Hola. Tengo tus ${works.length} obras listas para trabajar. Pídeme que arme tu web completa desde cero, que redacte una biografía curatorial extensa, que agregue exposiciones o que genere un Front HTML a medida.`
          : 'Hola. Soy tu Arquitecto Web IA. Pídeme que arme tu sitio completo desde cero, redacte tu biografía curatorial, estructure tus exposiciones o cree un Front HTML propio.',
    },
  ])
  const [prompt, setPrompt] = useState('')
  const [localPendingConfig, setLocalPendingConfig] = useState<SiteConfig | null>(null)
  const [loading, setLoading] = useState(false)
  const [phaseIdx, setPhaseIdx] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const pendingConfig = previewConfig !== undefined ? previewConfig : localPendingConfig

  const cancelRequest = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setLoading(false)
  }, [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      onThinkingChange?.({ active: false, message: '', cancel: () => {} })
    }
  }, [onThinkingChange])

  useEffect(() => {
    if (!loading) {
      setPhaseIdx(0)
      return
    }
    const timer = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % THINKING_PHASES.length)
    }, 2600)
    return () => window.clearInterval(timer)
  }, [loading])

  useEffect(() => {
    onThinkingChange?.({
      active: loading,
      message: THINKING_PHASES[phaseIdx] ?? THINKING_PHASES[0],
      cancel: cancelRequest,
    })
  }, [loading, phaseIdx, cancelRequest, onThinkingChange])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages.length, pendingConfig, loading])

  const selectedLabel = selectedSection
    ? SECTION_TYPE_LABELS[selectedSection.type] ?? selectedSection.type
    : null

  async function sendPrompt(rawText: string) {
    const clean = rawText.trim()
    if (!clean || loading) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    }
    setMessages((prev) => [...prev, userMsg])
    setPrompt('')
    setLoading(true)
    setError(null)

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (editorToken) {
        headers['x-editor-token'] = editorToken
      }
      const res = await fetch('/api/ai-architect', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          artistSlug,
          prompt: clean,
          currentConfig: pendingConfig ?? currentConfig,
          works,
          ...(selectedSection?.id ?? selectedSectionId
            ? { selectedSectionId: selectedSection?.id ?? selectedSectionId ?? undefined }
            : {}),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        result?: {
          newConfig: SiteConfig
          reply: string
          highlights: string[]
          providerLabel?: string
        }
      }
      if (!res.ok || !data.ok || !data.result) {
        throw new Error(data.error ?? `Error ${res.status}`)
      }
      if (controller.signal.aborted) return

      setLocalPendingConfig(data.result.newConfig)
      onPreviewChange?.(data.result.newConfig)
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.result!.reply,
          highlights: data.result!.highlights,
          providerLabel: data.result!.providerLabel,
        },
      ])
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'No se pudo procesar tu pedido')
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
      }
      setLoading(false)
    }
  }

  function handleApply() {
    if (!pendingConfig) return
    onApply(pendingConfig)
    setLocalPendingConfig(null)
    onPreviewChange?.(null)
    setMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}`,
        role: 'assistant',
        text: '✓ Cambios aplicados a tu sitio. Puedes seguir afinando detalles o pulsar «Publicar».',
      },
    ])
  }

  function handleDiscard() {
    setLocalPendingConfig(null)
    onPreviewChange?.(null)
  }

  return (
    <section
      data-testid="ai-studio-chat"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}
    >
      <div style={studioCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: '0.45rem' }}>
          <strong style={{ fontSize: '0.84rem', color: STUDIO_COLORS.text }}>
            Arquitecto Web IA
          </strong>
          <span
            style={{
              fontSize: '0.66rem',
              padding: '0.12rem 0.45rem',
              borderRadius: '9999px',
              background: STUDIO_COLORS.accentSoft,
              color: STUDIO_COLORS.accent,
              fontWeight: 600,
            }}
          >
            {selectedLabel ? `Foco: ${selectedLabel}` : 'Sitio completo'}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            maxHeight: '280px',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '0.2rem 0.15rem 0.2rem 0',
          }}
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '94%',
                padding: '0.55rem 0.7rem',
                borderRadius: '8px',
                fontSize: '0.76rem',
                lineHeight: 1.48,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                background: msg.role === 'user' ? STUDIO_COLORS.primary : STUDIO_COLORS.chrome,
                color: msg.role === 'user' ? '#FFFFFF' : STUDIO_COLORS.text,
                border: msg.role === 'user' ? 'none' : `1px solid ${STUDIO_COLORS.border}`,
              }}
            >
              <div>{msg.text}</div>
              {msg.highlights && msg.highlights.length > 0 && (
                <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1rem', fontSize: '0.7rem', opacity: 0.88 }}>
                  {msg.highlights.map((h, idx) => (
                    <li key={idx}>{h}</li>
                  ))}
                </ul>
              )}
              {msg.providerLabel && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.64rem', opacity: 0.62 }}>
                  Motor: {msg.providerLabel}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div
              data-testid="ai-chat-thinking-bubble"
              style={{
                alignSelf: 'flex-start',
                maxWidth: '94%',
                padding: '0.6rem 0.75rem',
                borderRadius: '10px',
                background: '#FEFCFB',
                border: `1px solid ${STUDIO_COLORS.border}`,
              }}
            >
              <QuadroLoader
                size="sm"
                layout="inline"
                testId="ai-chat-q-loader"
                message={THINKING_PHASES[phaseIdx]}
                submessage="Quadro IA está diseñando…"
              />
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {pendingConfig && (
          <div
            style={{
              marginTop: '0.55rem',
              padding: '0.5rem 0.6rem',
              borderRadius: '7px',
              background: STUDIO_COLORS.accentSoft,
              border: `1px solid ${STUDIO_COLORS.accent}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
            }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: STUDIO_COLORS.accent }}>
              Vista previa activa en el lienzo
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button type="button" onClick={handleApply} style={{ ...studioPrimaryBtn, flex: 1 }}>
                Aplicar diseño
              </button>
              <button type="button" onClick={handleDiscard} style={studioSecondaryBtn}>
                Descartar
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" style={{ margin: '0.45rem 0 0', fontSize: '0.74rem', color: STUDIO_COLORS.danger }}>
            {error}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendPrompt(prompt)
          }}
          style={{ marginTop: '0.55rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
        >
          <textarea
            aria-label="Conversar con el Arquitecto IA"
            rows={3}
            value={prompt}
            disabled={loading}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ej. Ármame una web blanca minimalista con bio larga, mis exposiciones y precios ocultos…"
            style={studioTextareaStyle}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
            {loading ? (
              <button
                type="button"
                onClick={cancelRequest}
                style={studioSecondaryBtn}
              >
                Cancelar
              </button>
            ) : (
              <span style={{ fontSize: '0.68rem', color: STUDIO_COLORS.muted, alignSelf: 'center' }}>
                Previsualiza antes de aplicar
              </span>
            )}
            <button
              type="submit"
              disabled={loading || prompt.trim().length === 0}
              style={{
                ...studioPrimaryBtn,
                opacity: loading || prompt.trim().length === 0 ? 0.55 : 1,
              }}
            >
              {loading ? 'Diseñando…' : 'Enviar a IA →'}
            </button>
          </div>
        </form>
      </div>

      <div style={studioCardStyle}>
        <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: STUDIO_COLORS.muted, marginBottom: '0.45rem' }}>
          Acciones en 1 clic
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {STARTER_BLUEPRINTS.map((bp) => (
            <button
              key={bp.label}
              type="button"
              disabled={loading}
              onClick={() => void sendPrompt(bp.prompt)}
              style={{
                ...studioSecondaryBtn,
                justifyContent: 'flex-start',
                textAlign: 'left',
                padding: '0.42rem 0.55rem',
                fontSize: '0.73rem',
              }}
            >
              {bp.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
