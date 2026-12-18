import '@testing-library/jest-dom'
import { TextEncoder } from 'node:util'

// jsdom lacks TextEncoder, which the pg driver needs when a page test imports a store.
if (typeof globalThis.TextEncoder === 'undefined') {
  Object.assign(globalThis, { TextEncoder })
}
