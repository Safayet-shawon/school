import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { demoCookies, isOwnerId, newOwnerId, ownerCookieSeconds } from './config/demo';
import { routing } from './i18n/routing';

const localise = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  // A damaged ID is replaced like a missing one. It must never lead to records others use.
  const isNew =
    process.env.NEXT_PUBLIC_API_MODE === 'mock' &&
    !isOwnerId(request.cookies.get(demoCookies.data)?.value);
  const id = isNew ? newOwnerId() : '';
  if (isNew) request.cookies.set(demoCookies.data, id);
  const response = localise(request);
  // Each browser gets its own copy of the synthetic records. The ID identifies nobody.
  if (isNew) {
    response.cookies.set(demoCookies.data, id, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: ownerCookieSeconds,
    });
  }
  return response;
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
