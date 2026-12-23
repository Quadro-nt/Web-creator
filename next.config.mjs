/** @type {import('next').NextConfig} */
const remotePatterns = []

const mediaHost = process.env.NEXT_PUBLIC_MEDIA_HOST?.trim()
if (mediaHost) {
  remotePatterns.push({
    protocol: 'https',
    hostname: mediaHost,
    pathname: '/**',
  })
}

// Dev-only: hosts allowed to load Next.js dev resources (HMR / client chunks) when the
// dev server is opened from another machine (e.g. Tailscale IP). Comma-separated list.
const allowedDevOrigins = (process.env.NEXT_DEV_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const nextConfig = {
  ...(process.env.NEXT_OUTPUT_STANDALONE === 'true' ? { output: 'standalone' } : {}),
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  images: {
    remotePatterns,
  },
}

export default nextConfig
