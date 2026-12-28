import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { CorrectionQuery, RegisterQuery } from '@/api/services/teaching';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for attendance and for the pages of a teacher. */
export function teachingReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.teaching;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  return {
    day: read(keys.day, () => serverGet('/me/teaching-day')),
    classes: read(keys.classes, () => serverGet('/me/classes')),
    class: (sectionId: string) =>
      read(keys.class(sectionId), () =>
        serverGet('/me/classes/{sectionId}', { path: { sectionId } }),
      ),
    classroom: (lessonId: string) =>
      read(keys.classroom(lessonId), () =>
        serverGet('/classroom/{lessonId}', { path: { lessonId } }),
      ),
    registers: (query: RegisterQuery) =>
      read(keys.registers(query), () => serverGet('/attendance/sessions', { query })),
    register: (sessionId: string) =>
      read(keys.register(sessionId), () =>
        serverGet('/attendance/sessions/{sessionId}', { path: { sessionId } }),
      ),
    corrections: (query: CorrectionQuery) =>
      read(keys.corrections(query), () => serverGet('/attendance/corrections', { query })),
    daily: (date: string) =>
      read(keys.daily(date), () => serverGet('/attendance/daily', { query: { date } })),
  };
}
