import type { NextConfig } from 'next';

// Every admin page reads the signed-in session, so nothing is prerendered or cached: Cache
// Components (on in the Next template) is left off.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        // No search engine lists it, and no other site can put it in a frame and have a button pressed.
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    },
  ],
};

export default nextConfig;
