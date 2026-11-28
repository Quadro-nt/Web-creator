import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import EditorClient from '@/app/editor/[token]/EditorClient'
import { defaultSiteConfig, type SiteConfig } from '@/lib/schemas/site-config.schema'

type FetchArgs = [input: RequestInfo | URL, init?: RequestInit]

function mockFetchOk(): jest.Mock {
  const fn = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
  })) as unknown as jest.Mock
  return fn
}

describe('EditorClient', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    const mock = mockFetchOk()
    global.fetch = mock as unknown as typeof fetch
  })

  afterEach(() => {
    global.fetch = originalFetch
    jest.clearAllMocks()
  })

  it('renderiza ControlPanel y PreviewFrame con la configuración inicial', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    expect(screen.getByTestId('editor-root')).toBeTruthy()
    expect(screen.getByTestId('preview-frame')).toBeTruthy()
    expect(screen.getByDisplayValue(defaultSiteConfig.identity.siteTitle)).toBeTruthy()
    expect(screen.getByRole('button', { name: /guardar borrador/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /publicar/i })).toBeTruthy()
  })

  it('al hacer click en "Guardar borrador" llama a /api/draft con el slug y config', async () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /guardar borrador/i }))

    const fetchMock = global.fetch as unknown as jest.Mock
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    const [url, init] = fetchMock.mock.calls[0] as FetchArgs
    expect(url).toBe('/api/draft')
    expect(init?.method).toBe('POST')
    const body = JSON.parse(String(init?.body)) as { artistSlug: string; config: unknown }
    expect(body.artistSlug).toBe('luna-vega')
    expect(body.config).toEqual(defaultSiteConfig)
  })

  it('al hacer click en "Publicar" llama a /api/publish', async () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="marco-torres" works={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /publicar/i }))

    const fetchMock = global.fetch as unknown as jest.Mock
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    const [url, init] = fetchMock.mock.calls[0] as FetchArgs
    expect(url).toBe('/api/publish')
    expect(init?.method).toBe('POST')
    const body = JSON.parse(String(init?.body)) as { artistSlug: string }
    expect(body.artistSlug).toBe('marco-torres')
  })

  it('permite agregar un módulo, editar su contenido en el inspector y verlo en el lienzo', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Encargos / CTA' }))

    const preview = screen.getByTestId('preview-frame')
    expect(within(preview).getByText('¿Buscas una obra a medida?')).toBeTruthy()

    const titleInput = screen.getByDisplayValue('¿Buscas una obra a medida?')
    fireEvent.change(titleInput, { target: { value: 'Encargos personalizados 2026' } })

    expect(within(preview).getByText('Encargos personalizados 2026')).toBeTruthy()
  })

  it('permite deshacer y rehacer cambios desde la barra superior', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    const undoBtn = screen.getByRole('button', { name: 'Deshacer' }) as HTMLButtonElement
    const redoBtn = screen.getByRole('button', { name: 'Rehacer' }) as HTMLButtonElement
    expect(undoBtn.disabled).toBe(true)
    expect(redoBtn.disabled).toBe(true)

    const siteTitleInput = screen.getByDisplayValue(defaultSiteConfig.identity.siteTitle)
    fireEvent.change(siteTitleInput, { target: { value: 'Nuevo Título Studio' } })

    const preview = screen.getByTestId('preview-frame')
    expect(within(preview).getByRole('heading', { level: 1 }).textContent).toBe('Nuevo Título Studio')
    expect(undoBtn.disabled).toBe(false)

    fireEvent.click(undoBtn)
    expect(within(preview).getByRole('heading', { level: 1 }).textContent).toBe(
      defaultSiteConfig.identity.siteTitle
    )
    expect(redoBtn.disabled).toBe(false)

    fireEvent.click(redoBtn)
    expect(within(preview).getByRole('heading', { level: 1 }).textContent).toBe('Nuevo Título Studio')
  })

  it('permite cambiar a la pestaña Diseño y aplicar un preset curatorial', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    const tablist = screen.getByRole('tablist', { name: 'Herramientas del editor' })
    expect(tablist).toBeTruthy()
    const designTab = within(tablist).getByRole('tab', { name: 'Diseño' })
    expect(designTab.getAttribute('aria-selected')).toBe('false')

    fireEvent.click(designTab)
    expect(designTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Noche Inmersiva/i }))

    const templateSelect = screen.getByLabelText('Template') as HTMLSelectElement
    expect(templateSelect.value).toBe('immersive')
  })

  it('permite abrir los inspectores de Header y Barra de anuncios', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /Header/i }))
    expect(screen.getByText('Encabezado (Header)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← Sitio' }))

    fireEvent.click(screen.getByRole('button', { name: /Anuncios/i }))
    expect(screen.getByText('Barra de anuncios superior')).toBeTruthy()
  })

  it('permite agregar una Cinta animada y aplicar el preset Pop Studio', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Cinta animada' }))
    const preview = screen.getByTestId('preview-frame')
    expect(within(preview).getAllByText('OBRAS ORIGINALES').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('tab', { name: 'Diseño' }))
    fireEvent.click(screen.getByRole('button', { name: /Pop Studio/i }))
    expect(within(preview).getByText('NUEVA COLECCIÓN DISPONIBLE')).toBeTruthy()
  })

  it('en modo embeddedInStudio ajusta layout flex sin 100vh y oculta enlaces duplicados', () => {
    render(
      <EditorClient
        initialConfig={defaultSiteConfig}
        artistSlug="luna-vega"
        works={[]}
        embeddedInStudio
      />
    )

    const root = screen.getByTestId('editor-root')
    expect(root.style.flex).toContain('1')
    expect(root.style.minHeight).toBe('0')
    expect(root.style.height).not.toBe('100vh')
    expect(screen.queryByRole('link', { name: 'Ver sitio ↗' })).toBeNull()
    expect(screen.queryByText('luna-vega')).toBeNull()
  })

  it('navega las pestañas del panel izquierdo con teclado (ArrowRight/ArrowLeft)', () => {
    render(<EditorClient initialConfig={defaultSiteConfig} artistSlug="luna-vega" works={[]} />)

    const modulesTab = screen.getByRole('tab', { name: 'Módulos' })
    const pagesTab = screen.getByRole('tab', { name: 'Páginas' })
    modulesTab.focus()
    fireEvent.keyDown(modulesTab, { key: 'ArrowRight' })

    expect(pagesTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(pagesTab)

    fireEvent.keyDown(pagesTab, { key: 'ArrowLeft' })
    expect(modulesTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(modulesTab)
  })

  it('requiere confirmación en 2 pasos para "Descartar borrador"', async () => {
    const draftConfig: SiteConfig = {
      ...defaultSiteConfig,
      identity: { ...defaultSiteConfig.identity, siteTitle: 'Borrador Editado' },
    }
    render(
      <EditorClient
        initialConfig={draftConfig}
        publishedConfig={defaultSiteConfig}
        artistSlug="luna-vega"
        editorToken="tok-123"
        works={[]}
      />
    )

    const fetchMock = global.fetch as unknown as jest.Mock

    // Paso 1: clic inicial pide confirmación sin llamar a DELETE /api/draft
    fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }))
    expect(screen.getByRole('button', { name: '¿Confirmar?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()

    // Cancelar vuelve al botón normal
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('button', { name: '¿Confirmar?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Descartar borrador' })).toBeTruthy()

    // Confirmar ejecuta DELETE /api/draft y restaura la versión publicada
    fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Confirmar?' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as FetchArgs
    expect(url).toBe('/api/draft?artistSlug=luna-vega')
    expect(init?.method).toBe('DELETE')
    await waitFor(() =>
      expect(screen.getByDisplayValue(defaultSiteConfig.identity.siteTitle)).toBeTruthy()
    )
  })

  it('auto-resetea la confirmación de "Descartar borrador" tras 4 segundos', () => {
    jest.useFakeTimers()
    try {
      const draftConfig: SiteConfig = {
        ...defaultSiteConfig,
        identity: { ...defaultSiteConfig.identity, siteTitle: 'Borrador Editado' },
      }
      render(
        <EditorClient
          initialConfig={draftConfig}
          publishedConfig={defaultSiteConfig}
          artistSlug="luna-vega"
          editorToken="tok-123"
          works={[]}
        />
      )

      fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }))
      expect(screen.getByRole('button', { name: '¿Confirmar?' })).toBeTruthy()

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(screen.queryByRole('button', { name: '¿Confirmar?' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Descartar borrador' })).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })
})
