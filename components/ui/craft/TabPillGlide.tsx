'use client'

import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export interface TabPillItem<T extends string = string> {
  id: T
  label: string
  icon?: ReactNode
  ariaLabel?: string
  controlsId?: string
  buttonId?: string
  badge?: number
}

interface TabPillGlideProps<T extends string> {
  items: TabPillItem<T>[]
  activeId: T
  onChange: (id: T) => void
  layoutId: string
  ariaLabel: string
  mode?: 'tablist' | 'group'
  size?: 'sm' | 'md'
  fullWidth?: boolean
  columns?: number
  className?: string
}

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.7,
}

export function TabPillGlide<T extends string>({
  items,
  activeId,
  onChange,
  layoutId,
  ariaLabel,
  mode = 'tablist',
  size = 'md',
  fullWidth = false,
  columns,
  className = '',
}: TabPillGlideProps<T>) {
  const prefersReduced = useReducedMotion()
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (mode !== 'tablist' || items.length < 2) return
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = items.length - 1
    else return

    event.preventDefault()
    const target = items[nextIndex]
    if (!target) return
    onChange(target.id)
    buttonRefs.current[nextIndex]?.focus()
  }

  const paddingClass = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'

  return (
    <div
      role={mode === 'tablist' ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      style={
        columns
          ? { display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
          : undefined
      }
      className={`relative gap-0.5 rounded-lg border border-[#E4E4E7] bg-[#F4F4F6] p-0.5 ${
        columns ? 'grid w-full' : fullWidth ? 'inline-flex w-full items-center' : 'inline-flex items-center'
      } ${className}`}
    >
      {items.map((item, idx) => {
        const isActive = item.id === activeId
        const semanticProps =
          mode === 'tablist'
            ? {
                role: 'tab' as const,
                'aria-selected': isActive,
                'aria-controls': item.controlsId,
                tabIndex: isActive ? 0 : -1,
              }
            : {
                'aria-pressed': isActive,
              }

        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[idx] = el
            }}
            id={item.buttonId}
            type="button"
            aria-label={item.ariaLabel}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            {...semanticProps}
            className={`relative inline-flex min-h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#AF7D96] ${paddingClass} ${
              fullWidth ? 'flex-1' : ''
            } ${
              isActive
                ? 'text-[#7A4E65]'
                : 'text-[#58585F] hover:text-[#0E0706]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={prefersReduced ? { duration: 0 } : SPRING_TRANSITION}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[6px] border border-[#DFC8D4] bg-white shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon}
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="rounded-full bg-[#F7F1F4] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#7A4E65]">
                  {item.badge}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
