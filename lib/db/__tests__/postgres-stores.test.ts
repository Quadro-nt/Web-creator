/** @jest-environment node */
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals'
import { closeTestDb, createMigratedTestDb } from '../test-db'
import { setDbForTests, type PoolLike } from '../postgres'
import { createPostgresStorageAdapter } from '@/lib/storage/postgres-adapter'
import { createPostgresWorksAdapter } from '@/lib/works/postgres-adapter'
import { addSubscriber, listSubscribers } from '@/lib/newsletter/newsletter-store'
import {
  createArtistSiteForUser,
  deleteArtistSiteForUser,
  getArtistBySlugAndUserId,
  getArtistsByUserId,
  isSlugAvailable,
} from '@/lib/onboarding/artist-onboarding'
import { hashTokenSha256, validateEditorToken } from '@/lib/auth/token-validator'
import { checkLimit, incrementCount } from '@/lib/ai/rate-limiter'
import { logAIRequest } from '@/lib/ai/logger'
import type { SiteConfig } from '@/lib/storage'

const USER_ID = '00000000-0000-4000-8000-000000000001'
const OTHER_USER_ID = '00000000-0000-4000-8000-000000000002'

let db: PoolLike
const originalBackend = process.env.STORAGE_BACKEND

beforeEach(async () => {
  process.env.STORAGE_BACKEND = 'postgres'
  db = await createMigratedTestDb()
  setDbForTests(db)
  await db.query("INSERT INTO users (id, email) VALUES ($1, 'ana@example.com'), ($2, 'otro@example.com')", [
    USER_ID,
    OTHER_USER_ID,
  ])
})

afterAll(async () => {
  setDbForTests(null)
  await closeTestDb()
  if (originalBackend === undefined) delete process.env.STORAGE_BACKEND
  else process.env.STORAGE_BACKEND = originalBackend
})

async function createSite(slug = 'luna-vega', userId = USER_ID) {
  const result = await createArtistSiteForUser({
    userId,
    email: 'ana@example.com',
    displayName: 'Luna Vega',
    slug,
    template: 'editorial',
  })
  expect(result.ok).toBe(true)
  return result
}

describe('onboarding on Postgres', () => {
  it('creates a site with an empty works list and lists it for its owner only', async () => {
    await createSite()

    const mine = await getArtistsByUserId(USER_ID)
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ slug: 'luna-vega', displayName: 'Luna Vega', status: 'published', template: 'editorial' })
    expect(await getArtistsByUserId(OTHER_USER_ID)).toEqual([])
    expect(await getArtistBySlugAndUserId('luna-vega', OTHER_USER_ID)).toBeNull()

    const row = await db.query('SELECT owner_email, token_hash FROM artists WHERE slug = $1', ['luna-vega'])
    expect(row.rows[0].owner_email).toBe('ana@example.com')
    expect(row.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/)

    const works = await db.query('SELECT items FROM works WHERE artist_slug = $1', ['luna-vega'])
    expect(works.rows[0].items).toEqual([])
  })

  it('reports a taken slug and refuses to create it twice', async () => {
    await createSite()
    expect(await isSlugAvailable('luna-vega')).toMatchObject({ available: false, reason: 'Este subdominio ya está en uso.' })
    expect(await isSlugAvailable('sol-rojo')).toMatchObject({ available: true })

    const again = await createArtistSiteForUser({
      userId: OTHER_USER_ID,
      email: 'otro@example.com',
      displayName: 'Copia',
      slug: 'luna-vega',
      template: 'minimal-gallery',
    })
    expect(again).toMatchObject({ ok: false, status: 409 })
  })

  it('deletes only a site the user owns, with its works and subscribers', async () => {
    await createSite()
    await addSubscriber('luna-vega', 'fan@example.com')

    expect(
      await deleteArtistSiteForUser({ slug: 'luna-vega', userId: OTHER_USER_ID, confirmSlug: 'luna-vega' })
    ).toMatchObject({ ok: false, status: 404 })

    expect(
      await deleteArtistSiteForUser({ slug: 'luna-vega', userId: USER_ID, confirmSlug: 'luna-vega' })
    ).toEqual({ ok: true })
    expect(await getArtistsByUserId(USER_ID)).toEqual([])
    expect((await db.query('SELECT * FROM works')).rows).toEqual([])
    expect((await db.query('SELECT * FROM newsletter_subscribers')).rows).toEqual([])
  })
})

describe('site storage on Postgres', () => {
  it('saves, publishes and discards drafts', async () => {
    await createSite()
    const storage = createPostgresStorageAdapter()
    const published = (await storage.getPublished('luna-vega')) as SiteConfig
    expect(await storage.getDraft('luna-vega')).toBeNull()

    const draft = { ...published, identity: { ...published.identity, siteTitle: 'Nuevo título' } } as SiteConfig
    await storage.saveDraft('luna-vega', draft)
    expect((await storage.getDraft('luna-vega'))?.identity?.siteTitle).toBe('Nuevo título')
    expect((await getArtistsByUserId(USER_ID))[0].status).toBe('pending-draft')

    await storage.publish('luna-vega')
    expect((await storage.getPublished('luna-vega'))?.identity?.siteTitle).toBe('Nuevo título')
    expect(await storage.getDraft('luna-vega')).toBeNull()

    await storage.saveDraft('luna-vega', published)
    await storage.discardDraft('luna-vega')
    expect(await storage.getDraft('luna-vega')).toBeNull()
  })

  it('refuses to publish without a draft and ignores unsafe slugs', async () => {
    await createSite()
    const storage = createPostgresStorageAdapter()
    await expect(storage.publish('luna-vega')).rejects.toThrow('No hay borrador para publicar')
    expect(await storage.getPublished('../etc')).toBeNull()
    await expect(storage.saveDraft('../etc', {} as SiteConfig)).rejects.toThrow('Slug de artista inválido')
  })
})

describe('works on Postgres', () => {
  it('round-trips the works list', async () => {
    await createSite()
    const repo = createPostgresWorksAdapter()
    const work = {
      slug: 'marea',
      title: 'Marea',
      year: 2025,
      medium: 'Óleo',
      dimensions: '50x70',
      currency: 'PEN' as const,
      sold: false,
      images: ['/uploads/luna-vega/1-marea.jpg'],
      tags: [],
    }
    await repo.saveWorks('luna-vega', [work])
    expect(await repo.getWorks('luna-vega')).toEqual([work])
    expect(await repo.getWork('luna-vega', 'marea')).toEqual(work)
    expect(await repo.getWork('luna-vega', 'otra')).toBeNull()
    expect(await repo.getWorks('sin-sitio')).toEqual([])
  })
})

describe('newsletter on Postgres', () => {
  it('adds subscribers once, normalising the email', async () => {
    await createSite()
    expect(await addSubscriber('luna-vega', 'Fan@Example.com')).toEqual({ alreadySubscribed: false, total: 1 })
    expect(await addSubscriber('luna-vega', 'fan@example.com')).toEqual({ alreadySubscribed: true, total: 1 })
    const list = await listSubscribers('luna-vega')
    expect(list).toHaveLength(1)
    expect(list[0].email).toBe('fan@example.com')
    expect(Number.isNaN(Date.parse(list[0].createdAt))).toBe(false)
  })
})

describe('editor tokens on Postgres', () => {
  it('matches a token against the stored hash', async () => {
    await createSite()
    await db.query('UPDATE artists SET token_hash = $1 WHERE slug = $2', [hashTokenSha256('secreto-123'), 'luna-vega'])
    expect(await validateEditorToken('secreto-123')).toBe('luna-vega')
    expect(await validateEditorToken('otro')).toBeNull()
  })
})

describe('AI usage on Postgres', () => {
  it('counts requests per day and stores logs', async () => {
    await createSite()
    expect((await checkLimit('luna-vega')).remaining).toBe(20)
    await incrementCount('luna-vega')
    await incrementCount('luna-vega')
    expect((await checkLimit('luna-vega')).remaining).toBe(18)

    await logAIRequest({
      timestamp: new Date().toISOString(),
      artistSlug: 'luna-vega',
      prompt: 'hola',
      applied: true,
      unsatisfied: ['x'],
      validationError: null,
    })
    const logs = await db.query('SELECT prompt, unsatisfied FROM ai_logs')
    expect(logs.rows).toEqual([{ prompt: 'hola', unsatisfied: ['x'] }])
  })
})
