import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // playwright-core talks to a remote browser; keep it out of the bundle.
  serverExternalPackages: ['playwright-core'],
}

export default nextConfig
