import { describe, it, expect } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import ThemePanel from '../ThemePanel'
import { defaultSiteConfig, type SiteConfig } from '@/lib/schemas/site-config.schema'
import { STUDIO_COLORS, studioIconBtn } from '../studio-styles'

describe('ThemePanel accessibility contrast card', () => {
  it('renders both Texto / Fondo and Acento / Botón contrasts with real WCAG AA / AAA levels', () => {
    const config: SiteConfig = {
      ...defaultSiteConfig,
      styleTokens: {
        ...defaultSiteConfig.styleTokens,
        background: '#FAF8F5',
        text: '#161616', // ~16.9:1 -> AAA
        accent: '#9A5220', // white on #9A5220 ~5.8:1 -> AA
      },
    }

    render(<ThemePanel config={config} onChange={() => {}} />)

    const card = screen.getByTestId('theme-accessibility-card')
    expect(card.textContent).toContain('Texto / Fondo')
    expect(card.textContent).toContain('Acento / Botón')
    expect(card.textContent).toContain('AAA')
    expect(card.textContent).toContain('AA')
  })

  it('shows low-contrast warning when text/background ratio is below 4.5 while keeping accent button readable', () => {
    const config: SiteConfig = {
      ...defaultSiteConfig,
      styleTokens: {
        ...defaultSiteConfig.styleTokens,
        background: '#FFFFFF',
        text: '#CBD5E1', // low contrast
        accent: '#E2BE53', // dark text on gold -> AAA
      },
    }

    render(<ThemePanel config={config} onChange={() => {}} />)

    const card = screen.getByTestId('theme-accessibility-card')
    expect(card.textContent).toContain('Contraste bajo')
    expect(card.textContent).toContain('Acento / Botón')
    expect(card.textContent).toContain('AAA')
  })

  it('uses Atelier Quadro studio palette and 32px icon button tokens', () => {
    expect(STUDIO_COLORS.accent).toBe('#9A5220')
    expect(STUDIO_COLORS.chrome).toBe('#FAF8F5')
    expect(STUDIO_COLORS.primary).toBe('#161616')
    const btnStyle = studioIconBtn(false)
    expect(btnStyle.width).toBe('32px')
    expect(btnStyle.height).toBe('32px')
    expect(btnStyle.borderRadius).toBe('6px')
  })
})
