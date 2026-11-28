'use client'

import { useEffect, useRef, type RefObject } from 'react'

type UseModalAccessibilityOptions = {
  isOpen: boolean
  onClose: () => void
  containerRef: RefObject<HTMLElement | null>
  initialFocusRef?: RefObject<HTMLElement | null>
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function isFocusableVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('hidden')) return false
  if (el.getAttribute('aria-hidden') === 'true') return false
  if (el.tabIndex < 0) return false
  if (typeof window !== 'undefined') {
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return false
  }
  return true
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isFocusableVisible
  )
}

/**
 * Provides Escape-to-close, circular Tab/Shift+Tab focus trapping, and
 * trigger-focus restoration for modal dialogs.
 */
export function useModalAccessibility({
  isOpen,
  onClose,
  containerRef,
  initialFocusRef,
}: UseModalAccessibilityOptions): void {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const triggerElRef = useRef<HTMLElement | null>(null)
  const wasOpenRef = useRef(false)

  // Capture the triggering element before React commits child autoFocus.
  if (isOpen && !wasOpenRef.current && typeof document !== 'undefined') {
    triggerElRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
  }

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false
      return
    }

    wasOpenRef.current = true
    const container = containerRef.current
    const triggerEl = triggerElRef.current

    if (container) {
      const initialTarget = initialFocusRef?.current
      if (initialTarget && isFocusableVisible(initialTarget)) {
        if (document.activeElement !== initialTarget) {
          initialTarget.focus()
        }
      } else {
        const active = document.activeElement
        if (!active || !container.contains(active)) {
          const focusables = getFocusableElements(container)
          if (focusables.length > 0) {
            focusables[0].focus()
          } else {
            container.focus()
          }
        }
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
        return
      }

      if (e.key !== 'Tab') return
      const currentContainer = containerRef.current
      if (!currentContainer) return

      const focusables = getFocusableElements(currentContainer)
      if (focusables.length === 0) {
        e.preventDefault()
        currentContainer.focus()
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null

      if (e.shiftKey) {
        if (
          !active ||
          active === first ||
          active === currentContainer ||
          !currentContainer.contains(active)
        ) {
          e.preventDefault()
          last.focus()
        }
      } else if (
        !active ||
        active === last ||
        active === currentContainer ||
        !currentContainer.contains(active)
      ) {
        e.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      wasOpenRef.current = false
      if (triggerEl && typeof triggerEl.focus === 'function' && triggerEl.isConnected) {
        triggerEl.focus()
      }
    }
  }, [isOpen, containerRef, initialFocusRef])
}
