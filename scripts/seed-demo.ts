import { mkdir, readFile, writeFile } from 'fs/promises'
import Module from 'module'
import path from 'path'
import type { SiteConfig } from '../lib/schemas/site-config.schema'
import type { WorksFile } from '../lib/schemas/works.schema'

const REPO_ROOT = path.resolve(__dirname, '..')

function ensureAtAliasRegistered(): void {
  if (process.env.JEST_WORKER_ID) return
  const nodeModule = Module as unknown as {
    _resolveFilename?: (
      request: string,
      parent: unknown,
      isMain: boolean,
      options?: unknown,
    ) => string
    __quadroAliasRegistered?: boolean
  }
  if (nodeModule.__quadroAliasRegistered || typeof nodeModule._resolveFilename !== 'function') {
    return
  }
  const originalResolveFilename = nodeModule._resolveFilename
  nodeModule._resolveFilename = function (
    request: string,
    parent: unknown,
    isMain: boolean,
    options?: unknown,
  ): string {
    if (request.startsWith('@/')) {
      const mapped = path.join(REPO_ROOT, request.slice(2))
      return originalResolveFilename.call(this, mapped, parent, isMain, options)
    }
    return originalResolveFilename.call(this, request, parent, isMain, options)
  }
  nodeModule.__quadroAliasRegistered = true
}

function getSchemas(): {
  SiteConfigSchema: typeof import('../lib/schemas/site-config.schema').SiteConfigSchema
  WorksFileSchema: typeof import('../lib/schemas/works.schema').WorksFileSchema
} {
  ensureAtAliasRegistered()
  const siteConfigMod =
    require('../lib/schemas/site-config.schema') as typeof import('../lib/schemas/site-config.schema')
  const worksMod =
    require('../lib/schemas/works.schema') as typeof import('../lib/schemas/works.schema')
  return {
    SiteConfigSchema: siteConfigMod.SiteConfigSchema,
    WorksFileSchema: worksMod.WorksFileSchema,
  }
}

export const DEMO_SLUGS = ['luna-vega', 'marco-torres', 'sofia-rios'] as const
export type DemoSlug = (typeof DEMO_SLUGS)[number]

export interface SeedDemoOptions {
  dryRun?: boolean
  rootDir?: string
}

export interface SeedDemoArtistResult {
  slug: DemoSlug
  written: boolean
  worksCount: number
  sectionsCount: number
}

export interface SeedDemoResult {
  dryRun: boolean
  artists: SeedDemoArtistResult[]
}

/**
 * Loads, validates, and seeds demo configs and works from `data/demo-seed/<slug>/`
 * into `data/artists/<slug>/config.published.json` and `works.json`.
 * Never reads or modifies `token.txt` or `config.draft.json`.
 */
export async function runSeedDemo(options: SeedDemoOptions = {}): Promise<SeedDemoResult> {
  const { SiteConfigSchema, WorksFileSchema } = getSchemas()
  const dryRun = Boolean(options.dryRun)
  const rootDir = options.rootDir ?? process.cwd()
  const seedRoot = path.join(rootDir, 'data', 'demo-seed')
  const artistsRoot = path.join(rootDir, 'data', 'artists')

  const artists: SeedDemoArtistResult[] = []

  for (const slug of DEMO_SLUGS) {
    const configRaw = await readFile(path.join(seedRoot, slug, 'config.json'), 'utf-8')
    const worksRaw = await readFile(path.join(seedRoot, slug, 'works.json'), 'utf-8')

    const parsedConfig: SiteConfig = SiteConfigSchema.parse(JSON.parse(configRaw))
    const parsedWorks: WorksFile = WorksFileSchema.parse(JSON.parse(worksRaw))

    if (parsedWorks.artistSlug !== slug) {
      throw new Error(`works.json artistSlug mismatch for "${slug}": got "${parsedWorks.artistSlug}"`)
    }

    if (!dryRun) {
      const targetDir = path.join(artistsRoot, slug)
      await mkdir(targetDir, { recursive: true })
      await writeFile(
        path.join(targetDir, 'config.published.json'),
        `${JSON.stringify(parsedConfig, null, 2)}\n`,
        'utf-8'
      )
      await writeFile(
        path.join(targetDir, 'works.json'),
        `${JSON.stringify(parsedWorks, null, 2)}\n`,
        'utf-8'
      )
    }

    const homePage = parsedConfig.pages.find((p) => p.isHome) ?? parsedConfig.pages[0]
    artists.push({
      slug,
      written: !dryRun,
      worksCount: parsedWorks.works.length,
      sectionsCount: homePage?.sections.length ?? 0,
    })
  }

  return { dryRun, artists }
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run')
  runSeedDemo({ dryRun })
    .then((result) => {
      for (const item of result.artists) {
        console.log(
          `[seed-demo] ${item.slug}: works=${item.worksCount}, sections=${item.sectionsCount}, written=${item.written}`
        )
      }
    })
    .catch((err: unknown) => {
      console.error('[seed-demo] Error:', err instanceof Error ? err.message : String(err))
      process.exit(1)
    })
}
