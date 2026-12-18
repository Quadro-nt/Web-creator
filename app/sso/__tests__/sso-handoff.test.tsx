import '@testing-library/jest-dom/jest-globals'
import {
  describe,
  it,
  expect,
  jest,
  beforeAll,
  beforeEach,
  afterEach,
} from '@jest/globals'
import { render, screen, waitFor } from '@testing-library/react'

const mockPush = jest.fn()
const mockReplace = jest.fn()
const mockRefresh = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}))

let SsoHandoffClient: typeof import('../SsoHandoffClient').SsoHandoffClient
let AuthFormCard: typeof import('@/components/auth/AuthFormCard').AuthFormCard

beforeAll(async () => {
  ;({ SsoHandoffClient } = await import('../SsoHandoffClient'))
  ;({ AuthFormCard } = await import('@/components/auth/AuthFormCard'))
})

function createJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

describe('SsoHandoffClient & AuthFormCard SSO updates', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    mockPush.mockReset()
    mockReplace.mockReset()
    mockRefresh.mockReset()
    window.history.replaceState({}, '', '/sso')
  })

  afterEach(() => {
    global.fetch = originalFetch
    jest.restoreAllMocks()
  })

  it('renders Atelier card with email login and Qatalog link, without Google, when no token is present', () => {
    render(
      <SsoHandoffClient
        nextPath="/studio/luna-vega"
        qatalogUrl="https://quadro-nt.com/qatalog"
        hubUrl="https://quadro-nt.com"
      />
    )

    expect(screen.queryByRole('link', { name: /Google/i })).toBeNull()

    const emailLink = screen.getByRole('link', { name: /Ingresar con correo/i })
    expect(emailLink).toHaveAttribute('href', '/login?next=%2Fstudio%2Fluna-vega')

    const qatalogLink = screen.getByRole('link', { name: /Volver a Qatalog/i })
    expect(qatalogLink).toHaveAttribute('href', 'https://quadro-nt.com/qatalog')
  })

  it('cleans URL hash, exchanges the Hub #sso_token via /api/auth/sso-exchange, and redirects on success', async () => {
    window.history.replaceState({}, '', '/sso#sso_token=tok_123')

    const replaceStateSpy = jest.spyOn(window.history, 'replaceState')
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({ ok: true, redirectTo: '/studio/luna-vega' }, 200)
      )
    global.fetch = fetchMock

    render(
      <SsoHandoffClient
        nextPath="/studio/luna-vega"
        qatalogUrl="https://quadro-nt.com/qatalog"
        hubUrl="https://quadro-nt.com"
      />
    )

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/studio/luna-vega')
    })

    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/sso')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/sso-exchange',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: 'tok_123',
          next: '/studio/luna-vega',
        }),
      })
    )
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('shows accessible error alert and the email login when /api/auth/sso-exchange fails', async () => {
    window.history.replaceState({}, '', '/sso#sso_token=bad_token')

    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({ ok: false, error: 'Token inválido' }, 401)
      )
    global.fetch = fetchMock

    render(
      <SsoHandoffClient
        nextPath="/studio"
        qatalogUrl="https://quadro-nt.com/qatalog"
        hubUrl="https://quadro-nt.com"
      />
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Token inválido')

    expect(screen.getByRole('link', { name: /Ingresar con correo/i })).toHaveAttribute(
      'href',
      '/login?next=%2Fstudio'
    )
  })

  it('renders AuthFormCard with the legacy_token_deprecated message and no Google link', () => {
    render(<AuthFormCard mode="login" initialError="legacy_token_deprecated" />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'El acceso con enlace de token fue retirado por seguridad. Inicia sesión con tu cuenta para abrir tu estudio.'
    )
    expect(screen.queryByRole('link', { name: /Google/i })).toBeNull()
  })
})
