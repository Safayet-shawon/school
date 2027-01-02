import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { newNonce, pagePolicy } from './config/content-policy';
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
  const nonce = newNonce();
  const policy = pagePolicy(nonce, {
    development: process.env.NODE_ENV === 'development',
    apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
  });
  // Next.js reads the nonce from the policy of the request and puts it on its own scripts. Both
  // are always written here, so nobody can send a nonce along.
  request.headers.set('Content-Security-Policy', policy);
  request.headers.set('x-nonce', nonce);
  const response = localise(request);
  response.headers.set('Content-Security-Policy', policy);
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
  // An address with a dot is a file, except below a language, where it is a page as well.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)', '/(en|bn)/:path*'],
};
