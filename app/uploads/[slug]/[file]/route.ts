import { readFile } from 'fs/promises'
import path from 'path'
import { isSafeArtistSlug } from '@/lib/auth/verify-api-request'
import { getUploadsRoot } from '@/lib/media/media-adapter'

const SAFE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(jpe?g|png|webp|gif)$/i

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
}

/**
 * Serves uploaded images from getUploadsRoot(). Next only serves files that were in
 * public/ at build time, so images uploaded later (and those on the production volume)
 * come through here. Filenames are unique per upload, so they are cached as immutable.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; file: string }> }
) {
  const { slug, file } = await params
  const match = SAFE_FILENAME_RE.exec(file)
  if (!isSafeArtistSlug(slug) || !match || file.includes('..')) {
    return new Response('Not found', { status: 404 })
  }

  let body: Buffer
  try {
    body = await readFile(path.join(getUploadsRoot(), slug, file))
  } catch {
    return new Response('Not found', { status: 404 })
  }

  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': CONTENT_TYPES[match[1].toLowerCase()],
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
