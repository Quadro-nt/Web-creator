import { describe, it, expect } from '@jest/globals'
import {
  getShowcaseDemoConfig,
  getShowcaseDemoWorks,
  isShowcaseDemoSlug,
} from '@/lib/demo/demo-fallback'

describe('Showcase demo fallback for production Postgres', () => {
  it('resolves valid SiteConfig and local works for all 3 landing demos', async () => {
    for (const slug of ['luna-vega', 'marco-torres', 'sofia-rios']) {
      expect(isShowcaseDemoSlug(slug)).toBe(true)
      const cfg = await getShowcaseDemoConfig(slug)
      const works = await getShowcaseDemoWorks(slug)
      expect(cfg).not.toBeNull()
      expect(works.length).toBeGreaterThan(0)
    }
    expect(await getShowcaseDemoConfig('artista-inexistente')).toBeNull()
  })
})
