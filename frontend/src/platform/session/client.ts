import type { Institution, Session } from '@/api/types';
import { toProblem } from '@/api/problem';
import { authService } from '@/api/services/auth';
import { clearDemoCookie, demoCookies, setDemoCookie } from '@/config/demo';
import { env } from '@/config/env';
import { workspacesFor } from '../navigation/workspaces';
import { dropDrafts } from './drafts';

/** The person's main workspace, or the no-access page if they have none here. */
export function homePath(session: Session, institution?: Pick<Institution, 'enabledWorkspaces'>) {
  return `/${workspacesFor(session, institution)[0]?.slug ?? 'unauthorized'}`;
}

/**
 * The live API sets an HttpOnly cookie on login and there is nothing to store
 * here. The demo has no server session, so it remembers which fictional account
 * was chosen.
 */
export function rememberSession(session: Session) {
  if (env.apiMode === 'mock') setDemoCookie(demoCookies.account, session.user.id);
}

/**
 * Fails when the server did not end the session, because then the person is still signed in: the
 * cookie is out of reach for this page. A session that had already ended is what was asked for.
 */
export async function endSession() {
  try {
    await authService.logout();
  } catch (error) {
    // In the demo the cookie below is the whole session, so leaving always works.
    if (env.apiMode === 'live' && toProblem(error).code !== 'session_expired') throw error;
  } finally {
    // The next person at this computer must not find what was left unsaved.
    dropDrafts();
    if (env.apiMode === 'mock') clearDemoCookie(demoCookies.account);
  }
}
