'use client'

import { useState, type ChangeEvent } from 'react'
import type { SiteConfig } from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { STYLE_PRESETS } from '@/app/editor/[token]/EditorConfig'
import { getContrastRatio, pickReadableOnColor } from '@/lib/tokens/contrast'
import {
  buildClaudeFrontPrompt,
  STARTER_CUSTOM_FRONT_HTML,
} from '@/components/templates/shared/CustomFrontRenderer'
import ControlPanel from './ControlPanel'
import FontPicker from './FontPicker'
import {
  STUDIO_COLORS,
  studioCardStyle,
  studioInputStyle,
  studioPrimaryBtn,
  studioSecondaryBtn,
  studioTextareaStyle,
} from './studio-styles'

type Props = {
  config: SiteConfig
  works?: Artwork[]
  artistSlug?: string
  onChange: (patch: Partial<SiteConfig>) => void
}

const TRACKING_OPTIONS: Array<{ value: 'tight' | 'normal' | 'wide'; label: string }> = [
  { value: 'tight', label: 'Ajustado' },
  { value: 'normal', label: 'Normal' },
  { value: 'wide', label: 'Amplio' },
]

const RADIUS_OPTIONS: Array<{ value: 'none' | 'sm' | 'md' | 'lg'; label: string }> = [
  { value: 'none', label: 'Recto' },
  { value: 'sm', label: 'Suave' },
  { value: 'md', label: 'Medio' },
  { value: 'lg', label: 'Redondeado' },
]

type WcagLevel = 'AAA' | 'AA' | 'LOW'

function getWcagLevel(ratio: number): WcagLevel {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  return 'LOW'
}

export default function ThemePanel({ config, works = [], artistSlug = 'artista', onChange }: Props) {
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  function handleHtmlFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : ''
      if (!content.trim()) return
      onChange({
        customFront: {
          enabled: true,
          title: file.name.replace(/\.html?$/i, ''),
          html: content.slice(0, 240_000),
          css: config.customFront?.css ?? '',
        },
      })
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  async function handleCopyClaudePrompt() {
    const text = buildClaudeFrontPrompt(config, works, artistSlug)
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPrompt(true)
      window.setTimeout(() => setCopiedPrompt(false), 2500)
    } catch {
      // ignore clipboard errors in non-secure environments
    }
  }
  const textRatio = getContrastRatio(config.styleTokens.text, config.styleTokens.background)
  const textRoundedRatio = textRatio.toFixed(1)
  const textLevel = getWcagLevel(textRatio)

  const onAccentColor = pickReadableOnColor(config.styleTokens.accent)
  const accentRatio = getContrastRatio(onAccentColor, config.styleTokens.accent)
  const accentRoundedRatio = accentRatio.toFixed(1)
  const accentLevel = getWcagLevel(accentRatio)

  const hasLowContrast = textLevel === 'LOW' || accentLevel === 'LOW'

  const patchStyle = (patch: Partial<SiteConfig['styleTokens']>) => {
    onChange({
      styleTokens: {
        ...config.styleTokens,
        ...patch,
      },
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={studioCardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
          <strong style={{ fontSize: '0.8rem', color: STUDIO_COLORS.text }}>Estilos listos en 1 clic</strong>
          <span style={{ fontSize: '0.7rem', color: STUDIO_COLORS.muted }}>Presets</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.45rem' }}>
          {STYLE_PRESETS.map((preset) => {
            const st = preset.patch.styleTokens
            const isActive =
              st &&
              config.template === preset.patch.template &&
              config.styleTokens.background.toLowerCase() === st.background.toLowerCase() &&
              config.styleTokens.accent.toLowerCase() === st.accent.toLowerCase()
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange(preset.patch)}
                style={{
                  textAlign: 'left',
                  padding: '0.55rem 0.65rem',
                  borderRadius: '7px',
                  border: isActive
                    ? `1.5px solid ${STUDIO_COLORS.accent}`
                    : `1px solid ${STUDIO_COLORS.border}`,
                  background: isActive ? STUDIO_COLORS.accentSoft : STUDIO_COLORS.surface,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: STUDIO_COLORS.text }}>
                    {preset.name}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: STUDIO_COLORS.muted, marginTop: '0.15rem' }}>
                    {preset.description}
                  </div>
                </div>
                {st && (
                  <div style={{ display: 'flex', gap: '0.2rem', flexShrink: 0 }} aria-hidden="true">
                    <SwatchDot color={st.background} />
                    <SwatchDot color={st.text} />
                    <SwatchDot color={st.accent} />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div style={studioCardStyle}>
        <strong style={{ fontSize: '0.8rem', color: STUDIO_COLORS.text, display: 'block', marginBottom: '0.5rem' }}>
          Tipografías expresivas
        </strong>
        <FontPicker
          headingFont={config.styleTokens.headingFont}
          bodyFont={config.styleTokens.bodyFont}
          onSelectHeading={(font) => patchStyle({ headingFont: font })}
          onSelectBody={(font) => patchStyle({ bodyFont: font })}
        />
        <div style={{ marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: `1px solid ${STUDIO_COLORS.border}`, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: STUDIO_COLORS.text }}>
            <input
              type="checkbox"
              checked={Boolean(config.styleTokens.uppercaseHeadings)}
              onChange={(e) => patchStyle({ uppercaseHeadings: e.target.checked })}
            />
            Títulos siempre en MAYÚSCULAS
          </label>
          <div>
            <span style={{ fontSize: '0.72rem', color: STUDIO_COLORS.muted, display: 'block', marginBottom: '0.25rem' }}>
              Espaciado entre letras
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.25rem' }}>
              {TRACKING_OPTIONS.map((opt) => {
                const active = (config.styleTokens.headingTracking ?? 'normal') === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patchStyle({ headingTracking: opt.value })}
                    style={pillOptionStyle(active)}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      <div style={studioCardStyle}>
        <strong style={{ fontSize: '0.8rem', color: STUDIO_COLORS.text, display: 'block', marginBottom: '0.5rem' }}>
          Bordes, esquinas y superficie
        </strong>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', color: STUDIO_COLORS.muted, display: 'block', marginBottom: '0.25rem' }}>
              Esquinas de fotos y tarjetas
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.25rem' }}>
              {RADIUS_OPTIONS.map((opt) => {
                const active = (config.styleTokens.borderRadius ?? 'none') === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patchStyle({ borderRadius: opt.value })}
                    style={pillOptionStyle(active)}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: STUDIO_COLORS.text }}>
            <input
              type="checkbox"
              checked={Boolean(config.styleTokens.cardBorder)}
              onChange={(e) => patchStyle({ cardBorder: e.target.checked })}
            />
            Borde fino 1px en fotos y tarjetas
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.72rem', color: STUDIO_COLORS.muted }}>
            <span>Color secundario suave (bloques destacados)</span>
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              <input
                type="color"
                value={config.styleTokens.secondaryBg || '#f5f0e8'}
                onChange={(e) => patchStyle({ secondaryBg: e.target.value })}
                style={{ width: '32px', height: '30px', padding: 0, border: `1px solid ${STUDIO_COLORS.inputBorder}`, borderRadius: '4px' }}
              />
              <input
                type="text"
                aria-label="Código de color secundario suave"
                value={config.styleTokens.secondaryBg ?? ''}
                placeholder="Automático"
                onChange={(e) => patchStyle({ secondaryBg: e.target.value || undefined })}
                style={{ ...studioInputStyle, flex: 1 }}
              />
            </div>
          </label>
        </div>
      </div>

      <div
        data-testid="theme-accessibility-card"
        style={{
          ...studioCardStyle,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          background: hasLowContrast ? '#FFFBEB' : STUDIO_COLORS.successSoft,
          borderColor: hasLowContrast ? '#FDE68A' : '#A7F3D0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: STUDIO_COLORS.text }}>
              Contraste Texto / Fondo: {textRoundedRatio}:1
            </div>
            <div style={{ fontSize: '0.7rem', color: textLevel === 'LOW' ? '#92400E' : STUDIO_COLORS.success }}>
              {textLevel === 'LOW'
                ? 'Contraste bajo — se ajustará automáticamente'
                : `Legibilidad óptima WCAG ${textLevel}`}
            </div>
          </div>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '0.2rem 0.45rem',
              borderRadius: '9999px',
              background: '#FFFFFF',
              color: textLevel === 'LOW' ? '#92400E' : STUDIO_COLORS.success,
              border: '1px solid rgba(22, 22, 22, 0.08)',
              whiteSpace: 'nowrap',
            }}
          >
            {textLevel === 'LOW' ? 'Ajuste' : `WCAG ${textLevel}`}
          </span>
        </div>

        <div
          style={{
            borderTop: `1px solid ${hasLowContrast ? '#FDE68A' : '#A7F3D0'}`,
            paddingTop: '0.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
            <span
              aria-hidden="true"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.15rem 0.4rem',
                borderRadius: '4px',
                background: config.styleTokens.accent,
                color: onAccentColor,
                fontSize: '0.68rem',
                fontWeight: 700,
                border: '1px solid rgba(22, 22, 22, 0.12)',
                flexShrink: 0,
              }}
            >
              Aa
            </span>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: STUDIO_COLORS.text }}>
                Contraste Acento / Botón: {accentRoundedRatio}:1
              </div>
              <div style={{ fontSize: '0.7rem', color: accentLevel === 'LOW' ? '#92400E' : STUDIO_COLORS.success }}>
                {accentLevel === 'LOW'
                  ? 'Contraste bajo en botones — se ajustará automáticamente'
                  : `Legibilidad en botón WCAG ${accentLevel}`}
              </div>
            </div>
          </div>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '0.2rem 0.45rem',
              borderRadius: '9999px',
              background: '#FFFFFF',
              color: accentLevel === 'LOW' ? '#92400E' : STUDIO_COLORS.success,
              border: '1px solid rgba(22, 22, 22, 0.08)',
              whiteSpace: 'nowrap',
            }}
          >
            {accentLevel === 'LOW' ? 'Ajuste' : `WCAG ${accentLevel}`}
          </span>
        </div>
      </div>

      <ControlPanel config={config} onChange={onChange} hideIdentity />

      {/* Custom HTML / Claude / AI Studio Front Card */}
      <div
        style={{
          ...studioCardStyle,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
          borderColor: config.customFront?.enabled ? STUDIO_COLORS.accent : STUDIO_COLORS.border,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
          <strong style={{ fontSize: '0.8rem', color: STUDIO_COLORS.text }}>
            Front Personalizado (HTML / Claude / Cargo)
          </strong>
          <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: '9999px', background: STUDIO_COLORS.accentSoft, color: STUDIO_COLORS.accent, fontWeight: 700 }}>
            PRO
          </span>
        </div>
        <p style={{ margin: 0, fontSize: '0.72rem', color: STUDIO_COLORS.muted, lineHeight: 1.45 }}>
          ¿Diseñaste un front a medida en Claude, Google AI Studio o código propio? Súbelo aquí y quedará conectado en vivo a tus obras y precios de Qatalog.
        </p>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', fontWeight: 600, color: STUDIO_COLORS.text }}>
          <input
            type="checkbox"
            checked={Boolean(config.customFront?.enabled)}
            onChange={(e) =>
              onChange({
                customFront: {
                  enabled: e.target.checked,
                  html: config.customFront?.html?.trim() || STARTER_CUSTOM_FRONT_HTML,
                  css: config.customFront?.css ?? '',
                  title: config.customFront?.title ?? config.identity.siteTitle,
                },
              })
            }
          />
          Activar mi propio Front HTML
        </label>

        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <label
            style={{
              ...studioSecondaryBtn,
              cursor: 'pointer',
              flex: 1,
            }}
          >
            <span>↑ Subir archivo .html</span>
            <input
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleHtmlFileUpload}
              style={{ display: 'none' }}
            />
          </label>
          <button
            type="button"
            onClick={() => void handleCopyClaudePrompt()}
            style={{ ...studioPrimaryBtn, flex: 1 }}
          >
            {copiedPrompt ? '✓ Prompt copiado' : 'Copiar Prompt Claude'}
          </button>
        </div>

        {config.customFront?.enabled && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.2rem' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.72rem', color: STUDIO_COLORS.muted }}>
              <span>Código HTML (soporta window.QUADRO_SITE y {'{{worksGrid}}'})</span>
              <textarea
                aria-label="Código HTML del front personalizado"
                rows={7}
                value={config.customFront.html}
                onChange={(e) =>
                  onChange({
                    customFront: {
                      ...config.customFront!,
                      html: e.target.value,
                    },
                  })
                }
                style={{ ...studioTextareaStyle, fontFamily: 'monospace', fontSize: '0.72rem' }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.72rem', color: STUDIO_COLORS.muted }}>
              <span>CSS adicional (opcional)</span>
              <textarea
                aria-label="CSS adicional del front personalizado"
                rows={3}
                value={config.customFront.css ?? ''}
                onChange={(e) =>
                  onChange({
                    customFront: {
                      ...config.customFront!,
                      css: e.target.value,
                    },
                  })
                }
                style={{ ...studioTextareaStyle, fontFamily: 'monospace', fontSize: '0.72rem' }}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

function pillOptionStyle(active: boolean): React.CSSProperties {
  return {
    padding: '0.32rem 0.4rem',
    borderRadius: '6px',
    border: `1px solid ${active ? STUDIO_COLORS.accent : STUDIO_COLORS.inputBorder}`,
    background: active ? STUDIO_COLORS.accentSoft : STUDIO_COLORS.surface,
    color: active ? STUDIO_COLORS.accent : STUDIO_COLORS.text,
    fontSize: '0.72rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  }
}

function SwatchDot({ color }: { color: string }) {
  return (
    <span
      style={{
        width: '12px',
        height: '12px',
        borderRadius: '9999px',
        background: color,
        border: '1px solid rgba(22, 22, 22, 0.2)',
        display: 'inline-block',
      }}
    />
  )
}
