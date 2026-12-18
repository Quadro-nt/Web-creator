import { promises as fs } from 'node:fs'
import path from 'node:path'
import { getStorageBackend } from '@/lib/db/backend'
import { getDb } from '@/lib/db/postgres'

export type AILogEntry = {
  timestamp: string
  artistSlug: string
  prompt: string
  applied: boolean
  unsatisfied: string[]
  validationError: string | null
}

function resolveBaseDir(baseDir?: string): string {
  return baseDir ?? path.join(process.cwd(), 'data', 'artists')
}

export async function logAIRequest(
  entry: AILogEntry,
  baseDir?: string
): Promise<void> {
  if (!baseDir && getStorageBackend() === 'postgres') {
    await getDb().query(
      `INSERT INTO ai_logs (artist_slug, prompt, applied, unsatisfied, validation_error, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entry.artistSlug,
        entry.prompt,
        entry.applied,
        JSON.stringify(entry.unsatisfied),
        entry.validationError,
        entry.timestamp,
      ]
    )
    return
  }

  const dir = path.join(resolveBaseDir(baseDir), entry.artistSlug)
  const file = path.join(dir, 'ai-log.jsonl')
  await fs.mkdir(dir, { recursive: true })
  await fs.appendFile(file, JSON.stringify(entry) + '\n', 'utf8')
}
