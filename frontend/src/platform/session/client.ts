import type { Institution, Session } from '@/api/types';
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

export async function endSession() {
  try {
    await authService.logout();
  } finally {
    // The next person at this computer must not find what was left unsaved.
    dropDrafts();
    if (env.apiMode === 'mock') clearDemoCookie(demoCookies.account);
  }
}
