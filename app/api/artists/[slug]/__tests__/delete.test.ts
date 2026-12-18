/**
 * @jest-environment node
 */
import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals'

const mockGetSessionUserFromRequest = jest.fn<() => Promise<{ id: string; email: string } | null>>()
const mockDeleteArtistSiteForUser = jest.fn<
  (params: { slug: string; userId: string; confirmSlug: string }) => Promise<
    { ok: true } | { ok: false; status: 400 | 404; error: string }
  >
>()
const mockRevalidatePath = jest.fn()

jest.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}))

jest.mock('@/lib/auth/session', () => {
  const actual = jest.requireActual('@/lib/auth/session') as Record<string, unknown>
  return {
    ...actual,
    getSessionUserFromRequest: () => mockGetSessionUserFromRequest(),
  }
})

jest.mock('@/lib/onboarding/artist-onboarding', () => {
  const actual = jest.requireActual('@/lib/onboarding/artist-onboarding') as Record<string, unknown>
  return {
    ...actual,
    deleteArtistSiteForUser: (params: { slug: string; userId: string; confirmSlug: string }) =>
      mockDeleteArtistSiteForUser(params),
  }
})

let DELETE: (req: Request, context: { params: Promise<{ slug: string }> }) => Promise<Response>

beforeAll(async () => {
  ;({ DELETE } = await import('@/app/api/artists/[slug]/route'))
})

describe('DELETE /api/artists/[slug]', () => {
  beforeEach(() => {
    mockGetSessionUserFromRequest.mockReset()
    mockDeleteArtistSiteForUser.mockReset()
    mockRevalidatePath.mockReset()
  })

  it('returns 401 when unauthenticated', async () => {
    mockGetSessionUserFromRequest.mockResolvedValue(null)

    const res = await DELETE(
      new Request('http://localhost:3000/api/artists/lionel-arts', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmSlug: 'lionel-arts' }),
      }),
      { params: Promise.resolve({ slug: 'lionel-arts' }) }
    )

    expect(res.status).toBe(401)
    expect(mockDeleteArtistSiteForUser).not.toHaveBeenCalled()
  })

  it('returns 400 when confirmSlug does not match slug', async () => {
    mockGetSessionUserFromRequest.mockResolvedValue({ id: 'user-1', email: 'a@b.com' })

    const res = await DELETE(
      new Request('http://localhost:3000/api/artists/lionel-arts', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmSlug: 'otro-slug' }),
      }),
      { params: Promise.resolve({ slug: 'lionel-arts' }) }
    )

    expect(res.status).toBe(400)
    expect(mockDeleteArtistSiteForUser).not.toHaveBeenCalled()
  })

  it('returns 404 when site does not exist or belongs to another user', async () => {
    mockGetSessionUserFromRequest.mockResolvedValue({ id: 'user-1', email: 'a@b.com' })
    mockDeleteArtistSiteForUser.mockResolvedValue({
      ok: false,
      status: 404,
      error: 'Sitio no encontrado.',
    })

    const res = await DELETE(
      new Request('http://localhost:3000/api/artists/ajeno', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmSlug: 'ajeno' }),
      }),
      { params: Promise.resolve({ slug: 'ajeno' }) }
    )

    expect(res.status).toBe(404)
    expect(mockRevalidatePath).not.toHaveBeenCalled()
  })

  it('returns 200, calls deleteArtistSiteForUser, and revalidates paths on exact match', async () => {
    mockGetSessionUserFromRequest.mockResolvedValue({ id: 'user-1', email: 'a@b.com' })
    mockDeleteArtistSiteForUser.mockResolvedValue({ ok: true })

    const res = await DELETE(
      new Request('http://localhost:3000/api/artists/lionel-arts', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmSlug: ' lionel-arts ' }),
      }),
      { params: Promise.resolve({ slug: 'lionel-arts' }) }
    )

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(mockDeleteArtistSiteForUser).toHaveBeenCalledWith({
      slug: 'lionel-arts',
      userId: 'user-1',
      confirmSlug: ' lionel-arts ',
    })
    expect(mockRevalidatePath).toHaveBeenCalledWith('/sites/lionel-arts', 'layout')
    expect(mockRevalidatePath).toHaveBeenCalledWith('/studio')
  })
})
