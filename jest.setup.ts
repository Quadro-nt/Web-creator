import '@testing-library/jest-dom'
import { TextEncoder } from 'node:util'

// jsdom lacks TextEncoder, which the pg driver needs when a page test imports a store.
if (typeof globalThis.TextEncoder === 'undefined') {
  Object.assign(globalThis, { TextEncoder })
}

if (typeof globalThis.WebSocket === 'undefined') {
  class MinimalWebSocketStub {
    static CONNECTING = 0
    static OPEN = 1
    static CLOSING = 2
    static CLOSED = 3
    readyState = 3
    close() {}
    send() {}
  }
  ;(globalThis as unknown as { WebSocket: unknown }).WebSocket = MinimalWebSocketStub
}
