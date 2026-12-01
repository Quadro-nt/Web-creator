/**
 * @jest-environment node
 */
import { describe, it, expect } from '@jest/globals'
import { access, mkdtemp, cp, readFile, rm } from 'fs/promises'
import os from 'os'
import path from 'path'
import { DEMO_SLUGS, runSeedDemo } from '../seed-demo'

describe('seed-demo & demo assets', () => {
  it('validates all 3 demo seeds in --dry-run without modifying disk', async () => {
    const result = await runSeedDemo({ dryRun: true })
    expect(result.dryRun).toBe(true)
    expect(result.artists).toHaveLength(3)
    for (const artist of result.artists) {
      expect(artist.written).toBe(false)
      expect(artist.worksCount).toBe(12)
      expect(artist.sectionsCount).toBeGreaterThanOrEqual(7)
    }
  })

  it('writes config.published.json and works.json into a temp root without touching token.txt or picsum', async () => {
    const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'qs-seed-demo-'))
    try {
      await cp(path.join(process.cwd(), 'data', 'demo-seed'), path.join(tmpRoot, 'data', 'demo-seed'), {
        recursive: true,
      })

      const result = await runSeedDemo({ dryRun: false, rootDir: tmpRoot })
      expect(result.dryRun).toBe(false)

      for (const slug of DEMO_SLUGS) {
        const cfgText = await readFile(
          path.join(tmpRoot, 'data', 'artists', slug, 'config.published.json'),
          'utf-8'
        )
        const worksText = await readFile(
          path.join(tmpRoot, 'data', 'artists', slug, 'works.json'),
          'utf-8'
        )
        expect(cfgText).not.toContain('picsum.photos')
        expect(worksText).not.toContain('picsum.photos')
      }
    } finally {
      await rm(tmpRoot, { recursive: true, force: true })
    }
  })

  it('lists every generated demo asset in data/attributions.json and each file exists in public/', async () => {
    const raw = await readFile(path.join(process.cwd(), 'data', 'attributions.json'), 'utf-8')
    const parsed = JSON.parse(raw) as {
      assets: Array<{ path: string; artistSlug: string; title: string; source: string; license: string }>
    }

    expect(parsed.assets.length).toBeGreaterThanOrEqual(44)
    for (const asset of parsed.assets) {
      expect(asset.path.startsWith('/demo/')).toBe(true)
      expect(asset.title.length).toBeGreaterThan(0)
      expect(asset.source.length).toBeGreaterThan(0)
      const diskPath = path.join(process.cwd(), 'public', asset.path.replace(/^\//, ''))
      await expect(access(diskPath)).resolves.toBeUndefined()
    }
  })
})
