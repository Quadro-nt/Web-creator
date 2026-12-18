import { describe, it, expect, afterEach } from '@jest/globals'
import { render, screen, within } from '@testing-library/react'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import { isAiEnabled } from '@/lib/ai/feature-flag'
import EditorClient from '@/app/editor/[token]/EditorClient'

const ORIGINAL = process.env.NEXT_PUBLIC_AI_ENABLED

function setFlag(value: string | undefined) {
  if (value === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED
  else process.env.NEXT_PUBLIC_AI_ENABLED = value
}

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED
  else process.env.NEXT_PUBLIC_AI_ENABLED = ORIGINAL
})

describe('AI feature flag (NEXT_PUBLIC_AI_ENABLED)', () => {
  it('is off unless the variable is exactly "true"', () => {
    for (const [value, expected] of [[undefined, false], ['false', false], ['1', false], ['true', true]] as const) {
      setFlag(value)
      expect(isAiEnabled()).toBe(expected)
    }
  })

  it('hides the IA tab and the "Pídeselo a la IA" button when off', () => {
    setFlag(undefined)
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)
    const tablist = screen.getByRole('tablist', { name: 'Herramientas del editor' })
    expect(within(tablist).queryByRole('tab', { name: 'IA' })).toBeNull()
    expect(within(tablist).getByRole('tab', { name: 'Diseño' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Pídeselo a la IA/i })).toBeNull()
  })

  it('shows the IA tab and the button when on', () => {
    setFlag('true')
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)
    const tablist = screen.getByRole('tablist', { name: 'Herramientas del editor' })
    expect(within(tablist).getByRole('tab', { name: 'IA' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Pídeselo a la IA/i })).toBeTruthy()
  })

})
