import type { Metadata } from 'next'
import type { CSSProperties } from 'react'
import { DM_Sans, Playfair_Display } from 'next/font/google'
import { defaultSiteConfig } from '@/lib/schemas/site-config.schema'
import { cssVarMap } from '@/lib/tokens/css-vars'
import { MotionProvider, ToastProvider } from '@/components/ui/craft'
import { QuadroAnalytics } from '@/components/analytics/QuadroAnalytics'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
})

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair-display',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Quadro Sites',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const vars = cssVarMap(defaultSiteConfig)
  return (
    <html
      lang="es"
      data-surface="external"
      data-product="sites"
      className={`${dmSans.variable} ${playfairDisplay.variable}`}
      style={vars as CSSProperties}
    >
      <body>
        <MotionProvider>
          <ToastProvider>{children}</ToastProvider>
        </MotionProvider>
        <QuadroAnalytics />
      </body>
    </html>
  )
}
