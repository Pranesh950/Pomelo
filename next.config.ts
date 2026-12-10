import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // playwright-core talks to a remote browser; keep it out of the bundle.
  serverExternalPackages: ['playwright-core'],
  async redirects() {
    return [
      { source: '/networks', destination: '/network', permanent: true },
      { source: '/agents', destination: '/office', permanent: true },
      { source: '/creators', destination: '/network', permanent: true },
      { source: '/login', destination: '/', permanent: true },
      { source: '/signup', destination: '/', permanent: true },
    ]
  },
}

export default nextConfig
