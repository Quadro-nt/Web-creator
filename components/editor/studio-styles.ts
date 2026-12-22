import type { CSSProperties } from 'react'

export const STUDIO_COLORS = {
  chrome: '#F9F9F9',
  surface: '#FFFFFF',
  border: '#E4E4E7',
  inputBorder: '#D4D4D8',
  primary: '#0E0706',
  primaryHover: '#2A2422',
  accent: '#7A4E65',
  accentSoft: '#F7F1F4',
  text: '#0E0706',
  muted: '#58585F',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  success: '#1A7A4A',
  successSoft: '#ECFDF5',
} as const

export const studioCardStyle: CSSProperties = {
  border: `1px solid ${STUDIO_COLORS.border}`,
  borderRadius: '8px',
  background: STUDIO_COLORS.surface,
  padding: '0.75rem',
}

export const studioLabelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.25rem',
  fontSize: '0.75rem',
  fontWeight: 500,
  color: '#2B2926',
}

export const studioInputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.45rem 0.55rem',
  border: `1px solid ${STUDIO_COLORS.inputBorder}`,
  borderRadius: '6px',
  fontSize: '0.82rem',
  background: STUDIO_COLORS.surface,
  color: STUDIO_COLORS.text,
  fontFamily: 'inherit',
}

export const studioSelectStyle: CSSProperties = {
  ...studioInputStyle,
  cursor: 'pointer',
}

export const studioTextareaStyle: CSSProperties = {
  ...studioInputStyle,
  resize: 'vertical',
  lineHeight: 1.5,
}

export const studioPrimaryBtn: CSSProperties = {
  padding: '0.45rem 0.85rem',
  background: STUDIO_COLORS.primary,
  color: '#ffffff',
  border: `1px solid ${STUDIO_COLORS.primary}`,
  borderRadius: '6px',
  fontSize: '0.8rem',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.35rem',
}

export const studioSecondaryBtn: CSSProperties = {
  padding: '0.45rem 0.85rem',
  background: STUDIO_COLORS.surface,
  color: STUDIO_COLORS.text,
  border: `1px solid ${STUDIO_COLORS.inputBorder}`,
  borderRadius: '6px',
  fontSize: '0.8rem',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.35rem',
}

export function studioIconBtn(disabled = false): CSSProperties {
  return {
    width: '32px',
    height: '32px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: `1px solid ${STUDIO_COLORS.inputBorder}`,
    borderRadius: '6px',
    background: disabled ? STUDIO_COLORS.chrome : STUDIO_COLORS.surface,
    color: disabled ? '#A39B90' : STUDIO_COLORS.text,
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '0.82rem',
    lineHeight: 1,
    padding: 0,
    fontFamily: 'inherit',
  }
}
