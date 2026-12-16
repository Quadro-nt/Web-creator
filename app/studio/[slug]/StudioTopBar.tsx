'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type StudioTopBarArtist = {
  slug: string
  displayName: string | null
}

export type StudioTopBarProps = {
  currentArtist: StudioTopBarArtist
  otherArtists: StudioTopBarArtist[]
  userEmail: string
}

/** Compact authenticated studio top bar with dashboard link, site switcher dropdown, public link, and logout. */
export default function StudioTopBar({
  currentArtist,
  otherArtists,
  userEmail,
}: StudioTopBarProps) {
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)
  const [open, setOpen] = useState(false)

  const currentLabel = currentArtist.displayName?.trim() || currentArtist.slug

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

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
        position: 'relative',
      }}
    >
      <style>{`
        .studio-topbar-email,
        .studio-topbar-back {
          display: inline-flex;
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
          .studio-topbar-email,
          .studio-topbar-back {
            display: none !important;
          }
          .studio-topbar-chip-label {
            max-width: 130px;
            overflow: hidden;
            text-overflow: ellipsis;
          }
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        <Link
          href="/studio"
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

        <Link
          href="/studio"
          className="studio-topbar-back studio-topbar-action"
          style={{
            color: '#D8D1C7',
            textDecoration: 'none',
            fontSize: '0.74rem',
            fontWeight: 500,
            padding: '0.22rem 0.58rem',
            borderRadius: '6px',
            border: '1px solid #3A3530',
            whiteSpace: 'nowrap',
          }}
        >
          ← Mis sitios
        </Link>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`Cambiar sitio (${currentLabel})`}
            onClick={() => setOpen((prev) => !prev)}
            className="studio-topbar-action"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              backgroundColor: '#24211E',
              border: '1px solid #3A3530',
              color: '#FAF8F5',
              borderRadius: '9999px',
              padding: '0.22rem 0.72rem',
              fontSize: '0.74rem',
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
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
            <span className="studio-topbar-chip-label">{currentLabel}</span>
            <span aria-hidden="true" style={{ color: '#C2B9AD', fontSize: '0.7rem' }}>
              ▾
            </span>
          </button>

          {open && (
            <>
              <div
                aria-hidden="true"
                data-testid="studio-switcher-backdrop"
                onClick={() => setOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 40,
                }}
              />
              <div
                role="menu"
                aria-label="Mis sitios"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  zIndex: 50,
                  minWidth: '230px',
                  backgroundColor: '#1E1C1A',
                  border: '1px solid #3A3530',
                  borderRadius: '10px',
                  padding: '0.4rem 0',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
                }}
              >
                <div
                  style={{
                    padding: '0.3rem 0.75rem',
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#A79E92',
                  }}
                >
                  Mis sitios
                </div>
                <div
                  style={{
                    borderTop: '1px solid #2F2B27',
                    margin: '0.25rem 0',
                  }}
                />
                <div
                  style={{
                    padding: '0.4rem 0.75rem',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: '#FAF8F5',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <span aria-hidden="true" style={{ color: '#E09153' }}>
                    ●
                  </span>
                  <span>{currentLabel} (actual)</span>
                </div>

                {otherArtists.map((artist) => {
                  const label = artist.displayName?.trim() || artist.slug
                  return (
                    <button
                      key={artist.slug}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false)
                        router.push(`/studio/${artist.slug}`)
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        padding: '0.42rem 0.75rem',
                        fontSize: '0.76rem',
                        color: '#D8D1C7',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        fontFamily: 'inherit',
                      }}
                    >
                      <span aria-hidden="true" style={{ color: '#8E867B' }}>
                        ○
                      </span>
                      <span>{label}</span>
                    </button>
                  )
                })}

                <div
                  style={{
                    borderTop: '1px solid #2F2B27',
                    margin: '0.25rem 0',
                  }}
                />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    router.push('/onboarding')
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: '0.42rem 0.75rem',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    color: '#E09153',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  + Nuevo sitio
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        <a
          href="https://quadro-nt.com/qatalog"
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
          Qatalog
        </a>

        <a
          href="https://quadro-nt.com/entrar-como"
          rel="noopener noreferrer"
          className="studio-topbar-action"
          style={{
            color: '#D8D1C7',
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
          Cambiar espacio
        </a>

        <a
          href={`/sites/${currentArtist.slug}`}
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
