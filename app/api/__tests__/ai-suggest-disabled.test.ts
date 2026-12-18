/**
 * @jest-environment node
 */
import { describe, it, expect, jest, afterEach } from '@jest/globals'

const ORIGINAL = process.env.NEXT_PUBLIC_AI_ENABLED

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED
  else process.env.NEXT_PUBLIC_AI_ENABLED = ORIGINAL
})

describe('POST /api/ai-suggest with the AI feature off', () => {
  it('answers 404 before reading the body when NEXT_PUBLIC_AI_ENABLED is not "true"', async () => {
    delete process.env.NEXT_PUBLIC_AI_ENABLED
    jest.resetModules()
    const { POST } = await import('@/app/api/ai-suggest/route')
    const res = await POST(new Request('http://localhost/api/ai-suggest', { method: 'POST', body: 'not json' }))
    expect(res.status).toBe(404)
  })

  it('keeps validating the request when NEXT_PUBLIC_AI_ENABLED is "true"', async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'true'
    jest.resetModules()
    const { POST } = await import('@/app/api/ai-suggest/route')
    const res = await POST(new Request('http://localhost/api/ai-suggest', { method: 'POST', body: 'not json' }))
    expect(res.status).toBe(400)
  })
})
