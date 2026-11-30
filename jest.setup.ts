import '@testing-library/jest-dom'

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
