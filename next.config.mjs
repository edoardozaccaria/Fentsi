/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
      // Foursquare Places photos CDN
      { protocol: 'https', hostname: 'fastly.4sqi.net' },
      { protocol: 'https', hostname: '*.4sqi.net' },
    ],
  },
  experimental: {
    // External packages that should not be bundled in the server bundle
    serverComponentsExternalPackages: ['@anthropic-ai/sdk'],
  },
  // Skip ESLint and TypeScript checks during build
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
}

export default nextConfig
