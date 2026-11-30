'use client'

import { useState } from 'react'

type VideoPlayerClientProps = {
  embedUrl: string
  posterUrl: string
  title: string
}

/** Poster-first video embed that mounts the external iframe on user click for deterministic rendering and privacy. */
export default function VideoPlayerClient({ embedUrl, posterUrl, title }: VideoPlayerClientProps) {
  const [playing, setPlaying] = useState(false)

  if (playing) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16/9',
          background: '#000',
          borderRadius: 'var(--radius-media)',
          overflow: 'hidden',
        }}
      >
        <iframe
          src={embedUrl}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
        />
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16/9',
        background: '#111111',
        borderRadius: 'var(--radius-media)',
        overflow: 'hidden',
      }}
    >
      <img
        src={posterUrl}
        alt={title}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(to top, rgba(10,10,10,0.65), rgba(10,10,10,0.2))',
        }}
      />
      <button
        type="button"
        onClick={() => setPlaying(true)}
        aria-label={`Reproducir video: ${title}`}
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.65rem',
          padding: '0.75rem 1.35rem',
          borderRadius: '9999px',
          border: '1px solid rgba(250, 248, 245, 0.7)',
          backgroundColor: '#161616',
          color: '#FAF8F5',
          fontSize: '0.875rem',
          fontWeight: 600,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          fontFamily: 'inherit',
        }}
      >
        <span aria-hidden="true">▶</span>
        <span>Ver video</span>
      </button>
    </div>
  )
}
