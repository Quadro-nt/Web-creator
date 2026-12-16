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

  it('renders Atelier card with Google CTA, email login, and Qatalog link when no token is present', () => {
    render(
      <SsoHandoffClient
        nextPath="/studio/luna-vega"
        qatalogUrl="https://quadro-nt.com/qatalog"
        hubUrl="https://quadro-nt.com"
      />
    )

    const googleCta = screen.getByRole('link', {
      name: /Continuar con cuenta Quadro \(Google\)/i,
    })
    expect(googleCta).toHaveAttribute(
      'href',
      '/api/auth/oauth/google?next=%2Fstudio%2Fluna-vega'
    )

    const emailLink = screen.getByRole('link', { name: /Ingresar con correo/i })
    expect(emailLink).toHaveAttribute('href', '/login?next=%2Fstudio%2Fluna-vega')

    const qatalogLink = screen.getByRole('link', { name: /Volver a Qatalog/i })
    expect(qatalogLink).toHaveAttribute('href', 'https://quadro-nt.com/qatalog')
  })

  it('cleans URL hash, exchanges #access_token via /api/auth/sso-exchange, and redirects on success', async () => {
    window.history.replaceState(
      {},
      '',
      '/sso#access_token=tok_123&refresh_token=ref_456'
    )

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
          refresh_token: 'ref_456',
          next: '/studio/luna-vega',
        }),
      })
    )
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('shows accessible error alert and Google CTA when /api/auth/sso-exchange fails', async () => {
    window.history.replaceState({}, '', '/sso#access_token=bad_token')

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

    const googleCta = screen.getByRole('link', {
      name: /Continuar con cuenta Quadro \(Google\)/i,
    })
    expect(googleCta).toHaveAttribute('href', '/api/auth/oauth/google?next=%2Fstudio')
  })

  it('renders AuthFormCard with legacy_token_deprecated message and propagates initialNext to Google OAuth link', () => {
    render(
      <AuthFormCard
        mode="login"
        initialError="legacy_token_deprecated"
        initialNext="/studio/luna-vega"
      />
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(
      'El acceso con enlace de token fue retirado por seguridad. Inicia sesión con tu cuenta Quadro (Google) para abrir tu estudio.'
    )

    const googleLink = screen.getByRole('link', {
      name: /Continuar con Google \(cuenta Quadro\)/i,
    })
    expect(googleLink).toHaveAttribute(
      'href',
      '/api/auth/oauth/google?next=%2Fstudio%2Fluna-vega'
    )
  })
})
