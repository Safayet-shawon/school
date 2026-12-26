import type { Session } from '@/api/types';

/** Names one person in one institution. Cache keys and requests both carry it. */
export const contextKey = (session: Pick<Session, 'institutionId' | 'user'>) =>
  `${session.institutionId}/${session.user.id}`;

/** Names what is kept in the browser. New rights start with an empty cache, so nothing stale stays. */
export const cacheContext = (session: Pick<Session, 'institutionId' | 'user' | 'accessVersion'>) =>
  `${contextKey(session)}@${session.accessVersion}`;
