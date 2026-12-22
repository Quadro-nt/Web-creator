'use client'

import type { Viewport } from '@/app/editor/[token]/EditorConfig'
import { TabPillGlide, type TabPillItem } from '@/components/ui/craft'

type Props = {
  viewport: Viewport
  onChange: (v: Viewport) => void
}

const VIEWPORT_ITEMS: TabPillItem<Viewport>[] = [
  { id: 'desktop', label: 'Escritorio', ariaLabel: 'Vista escritorio', icon: <DesktopIcon /> },
  { id: 'tablet', label: 'Tablet', ariaLabel: 'Vista tablet', icon: <TabletIcon /> },
  { id: 'mobile', label: 'Móvil', ariaLabel: 'Vista móvil', icon: <MobileIcon /> },
]

export default function PreviewToggle({ viewport, onChange }: Props) {
  return (
    <TabPillGlide
      mode="group"
      size="sm"
      layoutId="editor-viewport-pill"
      ariaLabel="Viewport"
      items={VIEWPORT_ITEMS}
      activeId={viewport}
      onChange={onChange}
    />
  )
}

function DesktopIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  )
}

function TabletIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <line x1="11" y1="18" x2="13" y2="18" />
    </svg>
  )
}

function MobileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <line x1="11" y1="18" x2="13" y2="18" />
    </svg>
  )
}
