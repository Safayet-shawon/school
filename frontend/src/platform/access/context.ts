import type { Session } from '@/api/types';

/** Names one person in one institution. Cache keys and requests both carry it. */
export const contextKey = (session: Pick<Session, 'institutionId' | 'user'>) =>
  `${session.institutionId}/${session.user.id}`;
