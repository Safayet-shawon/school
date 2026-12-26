import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { demoCookies } from './config/demo';
import { routing } from './i18n/routing';

const localise = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const isNew =
    process.env.NEXT_PUBLIC_API_MODE === 'mock' && !request.cookies.has(demoCookies.data);
  const id = isNew ? crypto.randomUUID().replaceAll('-', '') : '';
  if (isNew) request.cookies.set(demoCookies.data, id);
  const response = localise(request);
  // Each browser gets its own copy of the synthetic records. The ID identifies nobody.
  if (isNew) {
    response.cookies.set(demoCookies.data, id, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 2_592_000,
    });
  }
  return response;
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
