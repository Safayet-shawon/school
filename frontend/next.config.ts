import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { filePolicy } from './src/config/content-policy';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const securityHeaders = [
  // A page gets a stricter one with a nonce from src/proxy.ts, which takes the place of this.
  { key: 'Content-Security-Policy', value: filePolicy },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

// The tools hold the password of the fictional accounts, so no live build may be made with them.
if (process.env.NEXT_PUBLIC_API_MODE !== 'mock' && process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true')
  throw new Error('NEXT_PUBLIC_DEMO_TOOLS needs NEXT_PUBLIC_API_MODE=mock.');

/** Files named *.mock.ts are routes only in the demo, so a live build has no fictional API. */
const mockRoutes = process.env.NEXT_PUBLIC_API_MODE === 'mock' ? ['mock.ts'] : [];

const nextConfig: NextConfig = {
  pageExtensions: ['tsx', 'ts', ...mockRoutes],
  poweredByHeader: false,
  reactStrictMode: true,
  images: { formats: ['image/avif', 'image/webp'] },
  experimental: { optimizePackageImports: ['radix-ui', 'lucide-react'] },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
