/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
  // serverComponentsExternalPackages moved to top-level in Next.js 14.2+
  serverExternalPackages: ['@anthropic-ai/sdk'],
  // Skip ESLint and TypeScript checks during build
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
}

export default nextConfig
