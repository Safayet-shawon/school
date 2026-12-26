import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What a student or a linked guardian sees first, sent along with the page. */
export function ownReads(session: Session) {
  const { own } = queryKeys(cacheContext(session));
  return {
    student: { queryKey: own.student, queryFn: () => serverGet('/me/student') },
    children: { queryKey: own.children, queryFn: () => serverGet('/me/children') },
    child: (studentId: string): ServerRead => ({
      queryKey: own.child(studentId),
      queryFn: () => serverGet('/me/children/{studentId}', { path: { studentId } }),
    }),
  } satisfies Record<string, ServerRead | ((id: string) => ServerRead)>;
}
