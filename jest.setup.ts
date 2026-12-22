import '@testing-library/jest-dom'
import { TextEncoder } from 'node:util'

// jsdom lacks TextEncoder, which the pg driver needs when a page test imports a store.
if (typeof globalThis.TextEncoder === 'undefined') {
  Object.assign(globalThis, { TextEncoder })
}

// jsdom lacks window.matchMedia, which framer-motion's useReducedMotion reads.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}
