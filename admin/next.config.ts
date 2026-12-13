import type { NextConfig } from 'next';

// Every admin page reads the signed-in session, so nothing is prerendered or cached: Cache
// Components (on in the Next template) is left off.
const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
