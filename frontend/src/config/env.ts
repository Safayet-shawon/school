/** Next.js inlines NEXT_PUBLIC_* only when each one is read by its full name. */
const apiMode = process.env.NEXT_PUBLIC_API_MODE ?? 'live';

if (apiMode !== 'mock' && apiMode !== 'live') {
  throw new Error(`NEXT_PUBLIC_API_MODE must be "mock" or "live", received "${apiMode}".`);
}

export const env = {
  apiMode,
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1',
  demoTools: process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true',
} as const;
