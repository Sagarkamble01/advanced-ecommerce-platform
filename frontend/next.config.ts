import type { NextConfig } from 'next';

const apiOrigin =
  process.env.API_URL || (process.env.VERCEL ? undefined : 'http://localhost:4000');

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'http', hostname: 'localhost', port: '4000' },
    ],
  },
  poweredByHeader: false,
  ...(apiOrigin
    ? {
        async rewrites() {
          return [
            {
              source: '/api/:path*',
              destination: `${apiOrigin}/api/:path*`,
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
