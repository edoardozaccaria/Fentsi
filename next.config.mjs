/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
      // Foursquare Places photos CDN
      { protocol: 'https', hostname: 'fastly.4sqi.net' },
      { protocol: 'https', hostname: '*.4sqi.net' },
      // Google Places photos (resolved server-side, real CDN URLs)
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'maps.googleapis.com' },
      { protocol: 'https', hostname: 'streetviewpixels-pa.googleapis.com' },
    ],
  },
  serverExternalPackages: ['@anthropic-ai/sdk'],
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
}

export default nextConfig
