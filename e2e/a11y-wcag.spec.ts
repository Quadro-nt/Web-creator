import { test, expect, type Page } from '@playwright/test'

type AccessibleNameViolation = {
  tag: string
  id: string
  className: string
  htmlSnippet: string
}

type ContrastViolation = {
  tag: string
  text: string
  ratio: number
  minRatio: number
  fg: string
  bg: string
  fontSizePx: number
  fontWeight: number
  isLargeText: boolean
}

type AuditResult = {
  hasMain: boolean
  skipLink: {
    present: boolean
    href: string | null
    targetExists: boolean
    hasName: boolean
  }
  nameViolations: AccessibleNameViolation[]
  contrastViolations: ContrastViolation[]
}

async function runA11yAudit(page: Page): Promise<AuditResult> {
  return page.evaluate(() => {
    function isNodeOrAncestorHidden(el: Element): boolean {
      let cur: Element | null = el
      while (cur) {
        if (cur.hasAttribute('hidden') || cur.hasAttribute('inert')) return true
        if (cur.getAttribute('aria-hidden') === 'true') return true
        const cs = window.getComputedStyle(cur)
        if (cs.display === 'none' || cs.visibility === 'hidden') return true
        cur = cur.parentElement
      }
      return false
    }

    function isElementVisible(el: Element): boolean {
      if (isNodeOrAncestorHidden(el)) return false
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }

    function getAccessibleName(el: Element): string {
      const ariaLabel = el.getAttribute('aria-label')?.trim()
      if (ariaLabel) return ariaLabel

      const labelledBy = el.getAttribute('aria-labelledby')?.trim()
      if (labelledBy) {
        const parts = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
          .filter(Boolean)
        if (parts.length > 0) return parts.join(' ')
      }

      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
      ) {
        if (el.labels && el.labels.length > 0) {
          const labelText = Array.from(el.labels)
            .map((lbl) => lbl.textContent?.trim() ?? '')
            .filter(Boolean)
            .join(' ')
          if (labelText) return labelText
        }
        if (el instanceof HTMLInputElement) {
          if (el.type === 'submit' || el.type === 'button' || el.type === 'reset') {
            if (el.value.trim()) return el.value.trim()
          }
          if (el.type === 'image' && el.alt.trim()) {
            return el.alt.trim()
          }
        }
        return ''
      }

      const text = el.textContent?.replace(/\s+/g, ' ').trim()
      if (text) return text

      const img = el.querySelector('img[alt]')
      if (img) {
        const alt = img.getAttribute('alt')?.trim()
        if (alt) return alt
      }

      const svgLabel = el.querySelector('svg[aria-label]')?.getAttribute('aria-label')?.trim()
      if (svgLabel) return svgLabel

      const svgTitle = el.querySelector('svg > title')?.textContent?.trim()
      if (svgTitle) return svgTitle

      return ''
    }

    type Rgba = { r: number; g: number; b: number; a: number }

    function parseColor(raw: string): Rgba | null {
      const value = raw.trim().toLowerCase()
      if (!value) return null
      if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }

      const rgbMatch = value.match(
        /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
      )
      if (rgbMatch) {
        const r = Number.parseFloat(rgbMatch[1])
        const g = Number.parseFloat(rgbMatch[2])
        const b = Number.parseFloat(rgbMatch[3])
        let a = 1
        if (rgbMatch[4] !== undefined) {
          a = rgbMatch[4].endsWith('%')
            ? Number.parseFloat(rgbMatch[4]) / 100
            : Number.parseFloat(rgbMatch[4])
        }
        return { r, g, b, a: Math.max(0, Math.min(1, a)) }
      }

      const srgbMatch = value.match(
        /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)$/
      )
      if (srgbMatch) {
        const r = Number.parseFloat(srgbMatch[1]) * 255
        const g = Number.parseFloat(srgbMatch[2]) * 255
        const b = Number.parseFloat(srgbMatch[3]) * 255
        let a = 1
        if (srgbMatch[4] !== undefined) {
          a = srgbMatch[4].endsWith('%')
            ? Number.parseFloat(srgbMatch[4]) / 100
            : Number.parseFloat(srgbMatch[4])
        }
        return { r, g, b, a: Math.max(0, Math.min(1, a)) }
      }

      return null
    }

    function compositeOver(fg: Rgba, bg: Rgba): Rgba {
      const outA = fg.a + bg.a * (1 - fg.a)
      if (outA <= 0) return { r: 0, g: 0, b: 0, a: 0 }
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / outA,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / outA,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / outA,
        a: outA,
      }
    }

    function relativeLuminance(c: Rgba): number {
      const linearize = (ch: number) => {
        const srgb = Math.max(0, Math.min(255, ch)) / 255
        return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * linearize(c.r) + 0.7152 * linearize(c.g) + 0.0722 * linearize(c.b)
    }

    function formatRgb(c: Rgba): string {
      return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`
    }

    function computeEffectiveColors(el: Element): { fg: Rgba; bg: Rgba } | null {
      const chain: Element[] = []
      let cur: Element | null = el
      while (cur) {
        chain.push(cur)
        cur = cur.parentElement
      }
      // Top-down: [html, ..., el]
      chain.reverse()

      const elCs = window.getComputedStyle(el)
      const fgInitial = parseColor(elCs.color)
      if (!fgInitial) return null

      let textLayer: Rgba = fgInitial
      let bgLayer: Rgba = { r: 0, g: 0, b: 0, a: 0 }

      for (let i = chain.length - 1; i >= 0; i -= 1) {
        const node = chain[i]
        const cs = window.getComputedStyle(node)
        const bgColor = parseColor(cs.backgroundColor) ?? { r: 0, g: 0, b: 0, a: 0 }
        const rawOpacity = Number.parseFloat(cs.opacity)
        const opacity = Number.isFinite(rawOpacity) ? Math.max(0, Math.min(1, rawOpacity)) : 1

        textLayer = compositeOver(textLayer, bgColor)
        textLayer = { ...textLayer, a: textLayer.a * opacity }

        bgLayer = compositeOver(bgLayer, bgColor)
        bgLayer = { ...bgLayer, a: bgLayer.a * opacity }
      }

      const canvasWhite: Rgba = { r: 255, g: 255, b: 255, a: 1 }
      return {
        fg: compositeOver(textLayer, canvasWhite),
        bg: compositeOver(bgLayer, canvasWhite),
      }
    }

    // 1. Landmark <main> and .qs-skip-link
    const mainEl = document.querySelector('main')
    const hasMain = Boolean(mainEl && !isNodeOrAncestorHidden(mainEl))

    const skipEl = document.querySelector('.qs-skip-link')
    const skipHref = skipEl?.getAttribute('href') ?? null
    const skipTargetId = skipHref?.startsWith('#') ? skipHref.slice(1) : null
    const skipTargetExists = Boolean(skipTargetId && document.getElementById(skipTargetId))
    const skipHasName = Boolean(skipEl && getAccessibleName(skipEl).length > 0)

    // 2. Interactive elements accessible names
    const nameViolations: AccessibleNameViolation[] = []
    const interactiveEls = document.querySelectorAll(
      'button, a[href], input:not([type="hidden"]), select, textarea'
    )
    interactiveEls.forEach((el) => {
      if (!isElementVisible(el)) return
      const name = getAccessibleName(el)
      if (!name) {
        nameViolations.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          className: typeof el.className === 'string' ? el.className : '',
          htmlSnippet: el.outerHTML.slice(0, 180),
        })
      }
    })

    // 3. Contrast on h1, h2, enabled buttons, and main visible CTAs
    function isPrimaryCtaLink(el: Element): boolean {
      if (!(el instanceof HTMLAnchorElement)) return false
      if (el.classList.contains('qs-skip-link')) return false
      if (el.hasAttribute('data-style') || el.getAttribute('role') === 'button') return true
      const href = el.getAttribute('href') ?? ''
      if (href.includes('wa.me') || href.includes('/api/auth/oauth')) return true
      const cs = window.getComputedStyle(el)
      const bg = parseColor(cs.backgroundColor)
      const hasSolidBg = Boolean(bg && bg.a > 0.1)
      const borderTopWidth = Number.parseFloat(cs.borderTopWidth) || 0
      const borderRadius = Number.parseFloat(cs.borderTopLeftRadius) || 0
      const isPillOrCardCta = hasSolidBg || (borderTopWidth >= 1 && borderRadius >= 4)
      return isPillOrCardCta
    }

    const contrastViolations: ContrastViolation[] = []
    const candidates = document.querySelectorAll('h1, h2, button, a[href]')
    candidates.forEach((el) => {
      if (!isElementVisible(el)) return
      if (el.tagName.toLowerCase() === 'a' && !isPrimaryCtaLink(el)) return
      if (
        el instanceof HTMLButtonElement &&
        (el.disabled || el.getAttribute('aria-disabled') === 'true')
      ) {
        return
      }
      if (el.getAttribute('aria-disabled') === 'true') return

      const text = el.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      if (!text) return

      const cs = window.getComputedStyle(el)
      if (Number.parseFloat(cs.opacity) === 0) return

      const colors = computeEffectiveColors(el)
      if (!colors) return

      const l1 = relativeLuminance(colors.fg)
      const l2 = relativeLuminance(colors.bg)
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)

      const fontSizePx = Number.parseFloat(cs.fontSize) || 16
      const parsedWeight =
        cs.fontWeight === 'bold'
          ? 700
          : cs.fontWeight === 'normal'
            ? 400
            : Number.parseFloat(cs.fontWeight) || 400
      const isLargeText = fontSizePx >= 24 || (fontSizePx >= 18.66 && parsedWeight >= 700)
      const minRatio = isLargeText ? 3.0 : 4.5

      if (ratio < minRatio) {
        contrastViolations.push({
          tag: el.tagName.toLowerCase(),
          text: text.slice(0, 80),
          ratio: Number(ratio.toFixed(2)),
          minRatio,
          fg: formatRgb(colors.fg),
          bg: formatRgb(colors.bg),
          fontSizePx: Number(fontSizePx.toFixed(2)),
          fontWeight: parsedWeight,
          isLargeText,
        })
      }
    })

    return {
      hasMain,
      skipLink: {
        present: Boolean(skipEl),
        href: skipHref,
        targetExists: skipTargetExists,
        hasName: skipHasName,
      },
      nameViolations,
      contrastViolations,
    }
  })
}

test.describe('WCAG 2.2 AA Accessibility Audit', () => {
  test('Landing (/) cumple skip-link, main, nombres accesibles y contraste', async ({ page }) => {
    const res = await page.goto('/', { waitUntil: 'networkidle' })
    expect(res?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const audit = await runA11yAudit(page)
    expect(audit.hasMain).toBe(true)
    expect(audit.skipLink).toEqual({
      present: true,
      href: '#main-content',
      targetExists: true,
      hasName: true,
    })
    expect(audit.nameViolations).toEqual([])
    expect(audit.contrastViolations).toEqual([])
  })

  for (const authRoute of ['/login', '/signup'] as const) {
    test(`Autenticación (${authRoute}) cumple main, nombres accesibles y contraste`, async ({ page }) => {
      const res = await page.goto(authRoute, { waitUntil: 'networkidle' })
      expect(res?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      const audit = await runA11yAudit(page)
      expect(audit.hasMain).toBe(true)
      expect(audit.nameViolations).toEqual([])
      expect(audit.contrastViolations).toEqual([])
    })
  }

  for (const slug of ['luna-vega', 'marco-torres', 'sofia-rios'] as const) {
    test(`Sitio público (/sites/${slug}) cumple skip-link, main, nombres accesibles y contraste`, async ({ page }) => {
      const res = await page.goto(`/sites/${slug}`, { waitUntil: 'networkidle' })
      expect(res?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()

      const audit = await runA11yAudit(page)
      expect(audit.hasMain).toBe(true)
      expect(audit.skipLink.present).toBe(true)
      expect(audit.skipLink.targetExists).toBe(true)
      expect(audit.skipLink.hasName).toBe(true)
      expect(audit.nameViolations).toEqual([])
      expect(audit.contrastViolations).toEqual([])
    })
  }

  test('Página de obra (/sites/luna-vega/obras/formas-01 — Amanecer en el patio) cumple WCAG 2.2 AA, Lightbox y Ver en sala', async ({
    page,
  }) => {
    const res = await page.goto('/sites/luna-vega/obras/formas-01', { waitUntil: 'networkidle' })
    expect(res?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Amanecer en el patio')

    const initialAudit = await runA11yAudit(page)
    expect(initialAudit.hasMain).toBe(true)
    expect(initialAudit.skipLink.present).toBe(true)
    expect(initialAudit.skipLink.targetExists).toBe(true)
    expect(initialAudit.skipLink.hasName).toBe(true)
    expect(initialAudit.nameViolations).toEqual([])
    expect(initialAudit.contrastViolations).toEqual([])

    // Lightbox: apertura, auditoría dentro del diálogo y cierre con Escape
    const zoomBtn = page.getByRole('button', { name: 'Ampliar obra' })
    await zoomBtn.click()
    const dialog = page.getByRole('dialog', { name: /Vista ampliada de Amanecer en el patio/i })
    await expect(dialog).toBeVisible()

    const dialogAudit = await runA11yAudit(page)
    expect(dialogAudit.nameViolations).toEqual([])
    expect(dialogAudit.contrastViolations).toEqual([])

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    // Toggle "Ver en sala"
    const roomBtn = page.getByRole('button', { name: 'Ver en sala' })
    await expect(roomBtn).toHaveAttribute('aria-pressed', 'false')
    await roomBtn.click()
    await expect(roomBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(/Pared de referencia:/i)).toBeVisible()

    const roomAudit = await runA11yAudit(page)
    expect(roomAudit.nameViolations).toEqual([])
    expect(roomAudit.contrastViolations).toEqual([])

    await roomBtn.click()
    await expect(roomBtn).toHaveAttribute('aria-pressed', 'false')
  })

  test('Editor (/editor/token-luna-vega-dev) cumple nombres accesibles, contraste y retención de foco en PageModal', async ({
    page,
  }) => {
    const res = await page.goto('/editor/token-luna-vega-dev', { waitUntil: 'networkidle' })
    expect(res?.status()).toBe(200)
    await expect(page.getByTestId('editor-root')).toBeVisible()

    const initialAudit = await runA11yAudit(page)
    expect(initialAudit.hasMain).toBe(true)
    expect(initialAudit.nameViolations).toEqual([])
    expect(initialAudit.contrastViolations).toEqual([])

    // Abrir PageModal desde la pestaña Páginas
    await page.getByRole('tab', { name: 'Páginas' }).click()
    const newPageBtn = page.getByRole('button', { name: 'Nueva página' })
    await newPageBtn.click()

    const modal = page.getByRole('dialog', { name: 'Crear página' })
    await expect(modal).toBeVisible()

    // Habilitar todos los controles interactivos del loop rellenando título válido
    const titleInput = modal.getByLabel('Título', { exact: true })
    await expect(titleInput).toBeFocused()
    await titleInput.fill('Exposiciones Extra')

    const modalAudit = await runA11yAudit(page)
    expect(modalAudit.nameViolations).toEqual([])
    expect(modalAudit.contrastViolations).toEqual([])

    // Retención circular de foco con Tab y Shift+Tab dentro de PageModal
    const visitedIdsOrLabels = new Set<string>()
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab')
      const focusState = await modal.evaluate((el) => {
        const active = document.activeElement
        return {
          inside: Boolean(active && el.contains(active)),
          marker: active ? `${active.tagName}:${active.id || active.textContent?.trim() || ''}` : '',
        }
      })
      expect(focusState.inside).toBe(true)
      visitedIdsOrLabels.add(focusState.marker)
    }
    expect(visitedIdsOrLabels.size).toBeGreaterThanOrEqual(4)

    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Shift+Tab')
      const insideModal = await modal.evaluate((el) => el.contains(document.activeElement))
      expect(insideModal).toBe(true)
    }

    // Cierre con Escape y restauración de foco
    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    await expect(newPageBtn).toBeFocused()
  })
})
