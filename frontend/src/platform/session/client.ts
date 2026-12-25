import type { Session } from '@/api/types';
import { authService } from '@/api/services/auth';
import { clearDemoCookie, demoCookies, setDemoCookie } from '@/config/demo';
import { env } from '@/config/env';
import { workspaceForRole } from '../navigation/workspaces';

/** The first role is the person's main one, so that is where they land. */
export function homePath(session: Session) {
  return `/${workspaceForRole(session.roles[0]!).slug}`;
}

/**
 * The live API sets an HttpOnly cookie on login and there is nothing to store
 * here. The demo has no server session, so it remembers which fictional account
 * was chosen.
 */
export function rememberSession(session: Session) {
  if (env.apiMode === 'mock') setDemoCookie(demoCookies.account, session.user.id);
}

export async function endSession() {
  try {
    await authService.logout();
  } finally {
    if (env.apiMode === 'mock') clearDemoCookie(demoCookies.account);
  }
}
