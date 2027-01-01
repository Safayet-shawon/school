import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Only what holds for every page as it is. A rule for scripts needs a nonce for each answer,
 * because Next.js writes scripts into the page; docs/PHASE_10_5A_SECURITY.md says what is open.
 */
const contentPolicy = [
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentPolicy },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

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
