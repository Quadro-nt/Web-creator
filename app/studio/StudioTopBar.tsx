'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type StudioTopBarProps = {
  artistSlug: string
  displayName?: string | null
  userEmail: string
}

/** Compact authenticated studio top bar with site badge, public link, and logout action. */
export default function StudioTopBar({
  artistSlug,
  displayName,
  userEmail,
}: StudioTopBarProps) {
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)

  const trimmedName = displayName?.trim()
  const subdomainLabel = `${artistSlug}.quadro-nt.com`

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      setLoggingOut(false)
      router.push('/login')
      router.refresh()
    }
  }

  return (
    <nav
      aria-label="Quadro Studio"
      className="studio-topbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        minHeight: '44px',
        padding: '0.35rem 1rem',
        backgroundColor: '#161616',
        color: '#FAF8F5',
        borderBottom: '1px solid #2B2926',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        boxSizing: 'border-box',
        flexWrap: 'wrap',
        flexShrink: 0,
      }}
    >
      <style>{`
        .studio-topbar-email {
          display: inline;
        }
        .studio-topbar a:focus-visible,
        .studio-topbar button:focus-visible {
          outline: 2px solid #E09153;
          outline-offset: 2px;
        }
        .studio-topbar-action {
          transition: border-color 140ms ease, background-color 140ms ease;
        }
        .studio-topbar-action:hover {
          border-color: #6B645A !important;
          background-color: #24211E !important;
        }
        @media (max-width: 768px) {
          .studio-topbar-email {
            display: none;
          }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        <Link
          href="/"
          style={{
            color: '#FAF8F5',
            textDecoration: 'none',
            fontSize: '0.78rem',
            fontWeight: 700,
            letterSpacing: '0.14em',
            whiteSpace: 'nowrap',
            borderRadius: '4px',
          }}
        >
          QUADRO STUDIO
        </Link>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            backgroundColor: '#24211E',
            border: '1px solid #3A3530',
            color: '#D8D1C7',
            borderRadius: '9999px',
            padding: '0.18rem 0.68rem',
            fontSize: '0.74rem',
            whiteSpace: 'nowrap',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '9999px',
              backgroundColor: '#9A5220',
              flexShrink: 0,
            }}
          />
          {trimmedName ? (
            <>
              <span style={{ color: '#FAF8F5', fontWeight: 500 }}>{trimmedName}</span>
              <span aria-hidden="true" style={{ color: '#8E867B' }}>
                ·
              </span>
            </>
          ) : null}
          <span>{subdomainLabel}</span>
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        <a
          href={`/sites/${artistSlug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="studio-topbar-action"
          style={{
            color: '#FAF8F5',
            textDecoration: 'none',
            fontSize: '0.76rem',
            fontWeight: 500,
            padding: '0.28rem 0.68rem',
            borderRadius: '6px',
            border: '1px solid #3A3530',
            backgroundColor: 'transparent',
            whiteSpace: 'nowrap',
          }}
        >
          Ver sitio público ↗
        </a>

        <span
          className="studio-topbar-email"
          style={{
            fontSize: '0.76rem',
            color: '#C2B9AD',
            whiteSpace: 'nowrap',
          }}
        >
          {userEmail}
        </span>

        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="studio-topbar-action"
          style={{
            backgroundColor: '#24211E',
            color: '#FAF8F5',
            border: '1px solid #3A3530',
            borderRadius: '6px',
            padding: '0.28rem 0.68rem',
            fontSize: '0.76rem',
            fontWeight: 500,
            cursor: loggingOut ? 'wait' : 'pointer',
            opacity: loggingOut ? 0.7 : 1,
            fontFamily: 'inherit',
            whiteSpace: 'nowrap',
          }}
        >
          Cerrar sesión
        </button>
      </div>
    </nav>
  )
}
