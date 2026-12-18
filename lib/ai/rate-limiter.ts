import { promises as fs } from 'node:fs'
import path from 'node:path'
import { getStorageBackend } from '@/lib/db/backend'
import { getDb } from '@/lib/db/postgres'

const DEFAULT_LIMIT = 20

type DailyCount = { date: string; count: number }

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  resetAt: Date
}

function getLimit(): number {
  const raw = process.env.AI_DAILY_LIMIT_PER_ARTIST
  if (!raw) return DEFAULT_LIMIT
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_LIMIT
}

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10)
}

function nextDayUTC(): Date {
  const now = new Date()
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  )
}

function resolveBaseDir(baseDir?: string): string {
  return baseDir ?? path.join(process.cwd(), 'data', 'artists')
}

function getCountFile(artistSlug: string, baseDir?: string): string {
  return path.join(resolveBaseDir(baseDir), artistSlug, 'ai-daily-count.json')
}

async function readCount(file: string): Promise<DailyCount | null> {
  try {
    const raw = await fs.readFile(file, 'utf8')
    const parsed = JSON.parse(raw) as unknown
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as DailyCount).date === 'string' &&
      typeof (parsed as DailyCount).count === 'number'
    ) {
      return parsed as DailyCount
    }
  } catch {
    // archivo inexistente o corrupto: tratamos como "sin registro"
  }
  return null
}

export async function checkLimit(
  artistSlug: string,
  baseDir?: string
): Promise<RateLimitResult> {
  const limit = getLimit()
  const today = todayUTC()

  if (!baseDir && getStorageBackend() === 'postgres') {
    const { rows } = await getDb().query<{ count: number }>(
      'SELECT count FROM ai_daily_usage WHERE artist_slug = $1 AND usage_date = $2',
      [artistSlug, today]
    )
    const current = rows[0] ? Number(rows[0].count) : 0
    const remaining = Math.max(0, limit - current)
    return {
      allowed: current < limit,
      remaining,
      resetAt: nextDayUTC(),
    }
  }

  const file = getCountFile(artistSlug, baseDir)
  const stored = await readCount(file)
  const current = stored && stored.date === today ? stored.count : 0
  const remaining = Math.max(0, limit - current)
  return {
    allowed: current < limit,
    remaining,
    resetAt: nextDayUTC(),
  }
}

export async function incrementCount(
  artistSlug: string,
  baseDir?: string
): Promise<void> {
  const today = todayUTC()

  if (!baseDir && getStorageBackend() === 'postgres') {
    await getDb().query(
      `INSERT INTO ai_daily_usage (artist_slug, usage_date, count) VALUES ($1, $2, 1)
       ON CONFLICT (artist_slug, usage_date) DO UPDATE SET count = ai_daily_usage.count + 1`,
      [artistSlug, today]
    )
    return
  }

  const file = getCountFile(artistSlug, baseDir)
  const stored = await readCount(file)
  const current = stored && stored.date === today ? stored.count : 0
  const updated: DailyCount = { date: today, count: current + 1 }
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, JSON.stringify(updated), 'utf8')
}
