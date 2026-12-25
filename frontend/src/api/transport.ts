/**
 * Sends a request and returns the response. In mock mode the fictional API
 * answers inside the page, so the demo needs no service worker, which some
 * browsers refuse to install. In live mode the mock import is removed from the
 * bundle.
 */
const loadMock =
  process.env.NEXT_PUBLIC_API_MODE === 'mock' ? () => import('@/mocks/browser') : null;

/** Fetched with the page, so signing in does not wait for it or fail without it. */
if (typeof window !== 'undefined') loadMock?.().catch(() => undefined);

export async function transport(request: Request): Promise<Response> {
  if (loadMock) return (await loadMock()).answer(request);
  return fetch(request);
}
