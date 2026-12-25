import 'server-only';
import { headers } from 'next/headers';
import type { Institution, Session } from './types';

interface ServerReads {
  '/institution': Institution;
  '/session': Session;
}

/**
 * The two reads the server needs before it can render: who the institution is
 * and who is signed in. The host and cookies are forwarded so the backend can
 * resolve both itself.
 */
export async function serverGet<P extends keyof ServerReads>(
  path: P,
): Promise<ServerReads[P] | null> {
  const origin = process.env.API_ORIGIN;
  if (!origin) throw new Error('API_ORIGIN is required when NEXT_PUBLIC_API_MODE is "live".');
  const incoming = await headers();
  const response = await fetch(`${origin}/api/v1${path}`, {
    headers: {
      cookie: incoming.get('cookie') ?? '',
      'x-forwarded-host': incoming.get('host') ?? '',
    },
    cache: 'no-store',
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`GET ${path} failed with ${response.status}`);
  return (await response.json()) as ServerReads[P];
}
