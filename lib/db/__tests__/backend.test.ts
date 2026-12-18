/** @jest-environment node */
import { afterEach, describe, expect, it } from '@jest/globals'
import { getStorageBackend } from '../backend'

describe('getStorageBackend', () => {
  const original = process.env.STORAGE_BACKEND
  afterEach(() => {
    if (original === undefined) delete process.env.STORAGE_BACKEND
    else process.env.STORAGE_BACKEND = original
  })

  it('defaults to file and accepts file or postgres in any case', () => {
    delete process.env.STORAGE_BACKEND
    expect(getStorageBackend()).toBe('file')
    process.env.STORAGE_BACKEND = ' File '
    expect(getStorageBackend()).toBe('file')
    process.env.STORAGE_BACKEND = 'POSTGRES'
    expect(getStorageBackend()).toBe('postgres')
  })

  it('fails loudly on any other value instead of silently storing on files', () => {
    process.env.STORAGE_BACKEND = 'cloud'
    expect(() => getStorageBackend()).toThrow(/Unsupported STORAGE_BACKEND "cloud"/)
  })
})
