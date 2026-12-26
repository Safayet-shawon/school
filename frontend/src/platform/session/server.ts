import 'server-only';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { ApiProblem } from '@/api/problem';
import { serverGet } from '@/api/server-client';
import type { Permission, Session } from '@/api/types';
import { redirect } from '@/i18n/navigation';
import { can, canEverywhere } from '../access/permissions';

/** Resolved once per request and shared by every server component. */
export const getSession = cache(async (): Promise<Session | null> => {
  try {
    return await serverGet('/session');
  } catch (error) {
    if (error instanceof ApiProblem && error.code === 'session_expired') return null;
    throw error;
  }
});

/**
 * Sends people without a session, or without the permission, to the right screen.
 * With "anywhere" it is enough to hold the permission for one shift or section:
 * the API then answers with that part only.
 */
export async function requireSession(
  permission?: Permission,
  { anywhere = false } = {},
): Promise<Session> {
  const [session, locale] = await Promise.all([getSession(), getLocale()]);
  if (!session) return redirect({ href: '/login', locale });
  if (permission && !(anywhere ? can : canEverywhere)(session, permission)) {
    return redirect({ href: '/unauthorized', locale });
  }
  return session;
}
