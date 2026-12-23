'use client'

import { useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import type { SectionConfig, SectionType } from '@/lib/schemas/site-config.schema'
import {
  MODULE_CATALOG,
  SECTION_TYPE_LABELS,
  type ModuleCategory,
  type ModuleDefinition,
} from '@/app/editor/[token]/EditorConfig'
import {
  STUDIO_COLORS,
  studioCardStyle,
  studioIconBtn,
} from './studio-styles'
import { SearchExpand } from '@/components/ui/craft'

type Props = {
  sections: SectionConfig[]
  selectedSectionId?: string | null
  onAddModule: (type: SectionType) => void
  onSelectSection: (sectionId: string) => void
  onToggleSectionVisible?: (sectionId: string) => void
  onMoveSection?: (sectionId: string, direction: -1 | 1) => void
}

const CATEGORY_LABELS: Array<{ key: ModuleCategory; label: string }> = [
  { key: 'esenciales', label: 'Esenciales' },
  { key: 'contenido', label: 'Curaduría y narrativa' },
  { key: 'conversion', label: 'Conversión' },
]

export default function ModuleLibrary({
  sections,
  selectedSectionId,
  onAddModule,
  onSelectSection,
  onToggleSectionVisible,
  onMoveSection,
}: Props) {
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLowerCase()

  const filtered = MODULE_CATALOG.filter((m) => {
    if (!normalized) return true
    return (
      m.label.toLowerCase().includes(normalized) ||
      m.description.toLowerCase().includes(normalized) ||
      m.type.toLowerCase().includes(normalized)
    )
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
      {/* Live Outline of Current Page Sections (including hidden ones like Exhibitions!) */}
      {sections.length > 0 && (
        <div
          style={{
            ...studioCardStyle,
            padding: '0.6rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: STUDIO_COLORS.muted,
              }}
            >
              En esta página ({sections.filter((s) => s.visible).length}/{sections.length})
            </span>
            <span style={{ fontSize: '0.66rem', color: STUDIO_COLORS.muted }}>Clic para editar</span>
          </div>

          {sections.map((sec, idx) => {
            const isSelected = selectedSectionId === sec.id
            const secLabel = SECTION_TYPE_LABELS[sec.type] ?? sec.type
            return (
              <div
                key={sec.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.3rem',
                  padding: '0.32rem 0.45rem',
                  borderRadius: '6px',
                  border: `1px solid ${isSelected ? STUDIO_COLORS.accent : STUDIO_COLORS.border}`,
                  background: isSelected ? STUDIO_COLORS.accentSoft : STUDIO_COLORS.surface,
                  opacity: sec.visible ? 1 : 0.62,
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectSection(sec.id)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    textAlign: 'left',
                    fontSize: '0.76rem',
                    fontWeight: isSelected ? 700 : 500,
                    color: STUDIO_COLORS.text,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    flex: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {secLabel}
                  {!sec.visible ? ' (oculta)' : ''}
                </button>

                <div style={{ display: 'inline-flex', gap: '0.2rem', flexShrink: 0 }}>
                  {onMoveSection && sec.visible && (
                    <>
                      <button
                        type="button"
                        aria-label={`Subir sección ${secLabel}`}
                        disabled={idx === 0}
                        onClick={() => onMoveSection(sec.id, -1)}
                        style={{ ...studioIconBtn(idx === 0), width: '24px', height: '24px', fontSize: '0.68rem' }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Bajar sección ${secLabel}`}
                        disabled={idx === sections.length - 1}
                        onClick={() => onMoveSection(sec.id, 1)}
                        style={{ ...studioIconBtn(idx === sections.length - 1), width: '24px', height: '24px', fontSize: '0.68rem' }}
                      >
                        ↓
                      </button>
                    </>
                  )}
                  {onToggleSectionVisible && (
                    <button
                      type="button"
                      aria-label={`${sec.visible ? 'Ocultar' : 'Mostrar'} sección ${secLabel}`}
                      title={sec.visible ? 'Ocultar en la página' : 'Mostrar en la página'}
                      onClick={() => onToggleSectionVisible(sec.id)}
                      style={{
                        border: `1px solid ${STUDIO_COLORS.inputBorder}`,
                        background: sec.visible ? STUDIO_COLORS.surface : STUDIO_COLORS.accentSoft,
                        color: sec.visible ? STUDIO_COLORS.muted : STUDIO_COLORS.accent,
                        borderRadius: '5px',
                        padding: '0.15rem 0.4rem',
                        fontSize: '0.66rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {sec.visible ? 'Visible' : 'Activar'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: STUDIO_COLORS.muted,
          }}
        >
          Agregar secciones al sitio
        </span>
        <SearchExpand
          value={query}
          onChange={setQuery}
          placeholder="Buscar módulo…"
          ariaLabel="Buscar módulo"
          alwaysExpanded
        />
      </div>

      {CATEGORY_LABELS.map((cat) => {
        const group = filtered.filter((m) => m.category === cat.key)
        if (group.length === 0) return null
        return (
          <div key={cat.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <h3
              style={{
                margin: '0.15rem 0 0',
                fontSize: '0.7rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: STUDIO_COLORS.muted,
              }}
            >
              {cat.label}
            </h3>
            {group.map((mod) => {
              const existing = !mod.repeatable
                ? sections.find((s) => s.type === mod.type)
                : undefined
              return (
                <DraggableModuleCard
                  key={mod.type}
                  mod={mod}
                  existingId={existing?.id}
                  existingVisible={existing?.visible}
                  onAdd={() => onAddModule(mod.type)}
                  onSelectExisting={existing ? () => onSelectSection(existing.id) : undefined}
                />
              )
            })}
          </div>
        )
      })}

      {filtered.length === 0 && (
        <p style={{ margin: 0, fontSize: '0.78rem', color: STUDIO_COLORS.muted }}>
          No hay módulos que coincidan con “{query}”.
        </p>
      )}
    </div>
  )
}

function DraggableModuleCard({
  mod,
  existingId,
  existingVisible,
  onAdd,
  onSelectExisting,
}: {
  mod: ModuleDefinition
  existingId?: string
  existingVisible?: boolean
  onAdd: () => void
  onSelectExisting?: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `palette:${mod.type}`,
    data: { source: 'palette', moduleType: mod.type },
    disabled: Boolean(existingId),
  })

  const style: React.CSSProperties = {
    ...studioCardStyle,
    padding: '0.55rem 0.65rem',
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '0.5rem',
    opacity: isDragging ? 0.5 : 1,
    transform: transform ? CSS.Translate.toString(transform) : undefined,
    cursor: existingId ? 'default' : 'grab',
    background: existingId ? STUDIO_COLORS.chrome : STUDIO_COLORS.surface,
  }

  return (
    <div ref={setNodeRef} style={style} {...(existingId ? {} : { ...attributes, ...listeners })}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '0.8rem', color: STUDIO_COLORS.text }}>{mod.label}</strong>
          {existingId && onSelectExisting && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSelectExisting()
              }}
              style={{
                border: 'none',
                background: STUDIO_COLORS.accentSoft,
                color: STUDIO_COLORS.accent,
                borderRadius: '9999px',
                padding: '0.1rem 0.45rem',
                fontSize: '0.65rem',
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {existingVisible === false ? 'Oculta en página' : 'En página'}
            </button>
          )}
        </div>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.72rem', color: STUDIO_COLORS.muted, lineHeight: 1.35 }}>
          {mod.description}
        </p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (existingId && onSelectExisting) {
            onSelectExisting()
          } else {
            onAdd()
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={existingId ? `Ir a ${mod.label}` : `Agregar ${mod.label}`}
        title={existingId ? `Seleccionar ${mod.label}` : `Agregar ${mod.label}`}
        style={studioIconBtn(false)}
      >
        {existingId ? '→' : '+'}
      </button>
    </div>
  )
}
