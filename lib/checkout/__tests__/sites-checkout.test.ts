import { describe, it, expect } from '@jest/globals'
import {
  absolutizeSiteAssetUrl,
  inferIsEdition,
  signSitesCheckoutBody,
  verifySitesCheckoutBody,
} from '@/lib/checkout/sites-checkout'

describe('Quadro Sites unified checkout helpers', () => {
  it('verifies valid HMAC body signatures and rejects tampered or expired payloads', () => {
    const secret = 'quadro-test-s2s-secret'
    const ts = 1766500000
    const body = JSON.stringify({ artistSlug: 'lionel', artworkSlug: 'obra-1' })
    const sig = signSitesCheckoutBody(secret, ts, body)

    expect(
      verifySitesCheckoutBody({
        secret,
        rawTs: String(ts),
        rawBody: body,
        rawSignature: sig,
        now: ts + 15,
      })
    ).toEqual({ ok: true })

    expect(
      verifySitesCheckoutBody({
        secret,
        rawTs: String(ts),
        rawBody: body + 'tampered',
        rawSignature: sig,
        now: ts + 15,
      })
    ).toMatchObject({ ok: false, status: 401 })

    expect(
      verifySitesCheckoutBody({
        secret,
        rawTs: String(ts),
        rawBody: body,
        rawSignature: sig,
        now: ts + 600,
      })
    ).toMatchObject({ ok: false, status: 401 })
  })

  it('distinguishes unique originals from series/editions cleanly', () => {
    expect(inferIsEdition({ isEdition: undefined, edition: undefined })).toBe(false)
    expect(inferIsEdition({ isEdition: undefined, edition: 'Pieza única' })).toBe(false)
    expect(inferIsEdition({ isEdition: undefined, edition: '1/1' })).toBe(false)
    expect(inferIsEdition({ isEdition: undefined, edition: 'Edición de 10' })).toBe(true)
    expect(inferIsEdition({ isEdition: undefined, edition: '1/25' })).toBe(true)
    expect(inferIsEdition({ isEdition: undefined, edition: 'Serie limitada' })).toBe(true)
    expect(inferIsEdition({ isEdition: true, edition: 'Pieza única' })).toBe(true)
    expect(inferIsEdition({ isEdition: false, edition: 'Edición de 10' })).toBe(false)
  })

  it('absolutizes relative upload paths cleanly for Quadro checkout thumbnails', () => {
    expect(absolutizeSiteAssetUrl('/uploads/lionel/a.jpg', 'https://crea.quadro-nt.com')).toBe(
      'https://crea.quadro-nt.com/uploads/lionel/a.jpg'
    )
    expect(absolutizeSiteAssetUrl('https://cdn.example.com/a.jpg', 'https://crea.quadro-nt.com')).toBe(
      'https://cdn.example.com/a.jpg'
    )
  })
})
