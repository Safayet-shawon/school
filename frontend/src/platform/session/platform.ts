import 'server-only';
import { getLocale } from 'next-intl/server';
import type { PlatformPermission, Session } from '@/api/types';
import { redirect } from '@/i18n/navigation';
import { canOnPlatform } from '../access/permissions';
import { requireSession } from './server';

/**
 * Sends everybody who is no operator of Zerosoft26, or lacks the right, to the right screen. What
 * somebody may do in a school is never asked here.
 */
export async function requirePlatform(permission?: PlatformPermission): Promise<Session> {
  const session = await requireSession();
  if (!session.platform || (permission && !canOnPlatform(session, permission))) {
    return redirect({ href: '/unauthorized', locale: await getLocale() });
  }
  return session;
}
