import { test, expect, Page } from '@playwright/test'

const ARTISTS = ['luna-vega', 'marco-torres', 'sofia-rios'] as const

async function waitForImages(page: Page, perImageTimeoutMs = 15000) {
  await page.evaluate(async (timeoutMs) => {
    const images = Array.from(document.images)
    for (const img of images) {
      if (img.loading === 'lazy') {
        img.loading = 'eager'
      }
    }
    await Promise.all(
      images.map(
        (img) =>
          new Promise<void>((resolve) => {
            const finish = () => {
              if (typeof img.decode === 'function') {
                img.decode().catch(() => undefined).finally(resolve)
              } else {
                resolve()
              }
            }
            if (img.complete && img.naturalWidth > 0) {
              finish()
              return
            }
            const timer = setTimeout(resolve, timeoutMs)
            const done = () => {
              clearTimeout(timer)
              finish()
            }
            img.addEventListener('load', done, { once: true })
            img.addEventListener('error', done, { once: true })
          })
      )
    )
    window.scrollTo(0, 0)
  }, perImageTimeoutMs)
}

for (const slug of ARTISTS) {
  test(`museum dialect renders stable for ${slug}`, async ({ page }) => {
    await page.goto(`/sites/${slug}`, { waitUntil: 'load' })
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await waitForImages(page)
    await expect(page).toHaveScreenshot(`${slug}.png`, {
      fullPage: true,
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    })
  })
}
