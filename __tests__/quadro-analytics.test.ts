import { describe, it, expect } from '@jest/globals'
import {
  CLARITY_PROJECT_ID,
  GA4_MEASUREMENT_ID,
  buildQuadroAnalyticsSnippet,
  isQuadroProductionHost,
  isTrackablePublicPath,
} from '@/components/analytics/QuadroAnalytics'

describe('QuadroAnalytics', () => {
  it('allows only quadro-nt.com and subdomains', () => {
    expect(isQuadroProductionHost('crea.quadro-nt.com')).toBe(true)
    expect(isQuadroProductionHost('luna-vega.quadro-nt.com')).toBe(true)
    expect(isQuadroProductionHost('quadro-nt.com')).toBe(true)
    expect(isQuadroProductionHost('localhost')).toBe(false)
    expect(isQuadroProductionHost('100.100.186.115')).toBe(false)
    expect(isQuadroProductionHost('evilquadro-nt.com')).toBe(false)
  })

  it('tracks public pages and excludes private studio/editor/auth routes', () => {
    expect(isTrackablePublicPath('/')).toBe(true)
    expect(isTrackablePublicPath('/sites/luna-vega')).toBe(true)
    expect(isTrackablePublicPath('/obras/formas-01')).toBe(true)
    expect(isTrackablePublicPath('/studio')).toBe(false)
    expect(isTrackablePublicPath('/studio/luna-vega')).toBe(false)
    expect(isTrackablePublicPath('/editor/token-123')).toBe(false)
    expect(isTrackablePublicPath('/login')).toBe(false)
    expect(isTrackablePublicPath('/signup')).toBe(false)
    expect(isTrackablePublicPath('/onboarding')).toBe(false)
    expect(isTrackablePublicPath('/sso')).toBe(false)
  })

  it('builds a Consent Mode snippet with unified GA4 and Clarity IDs', () => {
    const snippet = buildQuadroAnalyticsSnippet()
    expect(snippet).toContain(GA4_MEASUREMENT_ID)
    expect(snippet).toContain(CLARITY_PROJECT_ID)
    expect(snippet).toContain('consent')
    expect(snippet).toContain('quadro-nt.com')
    expect(snippet).toContain('studio|editor|login|signup|onboarding|sso')
  })
})
