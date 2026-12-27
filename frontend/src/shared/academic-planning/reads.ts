import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  DayRange,
  OverviewQuery,
  ScheduleQuery,
  TimetableQuery,
} from '@/api/services/planning';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for routines, syllabuses and plans. */
export function planningReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.planning;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  return {
    options: read(keys.options, () => serverGet('/planning/options')),
    /**
     * Asks at once, while the active year is still being looked up. Without a year the API
     * takes the active one. The browser asks for it by name, so the answer is filed that way.
     */
    overviewAhead: (query: OverviewQuery) => {
      const answer = serverGet('/academics/overview', { query });
      // A failure is dealt with where the answer is used, which may be a moment later.
      answer.catch(() => undefined);
      return (named: OverviewQuery) => read(keys.overview(named), () => answer);
    },
    templates: (yearId: string | undefined) =>
      read(keys.templates(yearId), () => serverGet('/period-templates', { query: { yearId } })),
    timetables: (query: TimetableQuery) =>
      read(keys.timetables(query), () => serverGet('/timetables', { query })),
    timetable: (timetableId: string) =>
      read(keys.timetable(timetableId), () =>
        serverGet('/timetables/{timetableId}', { path: { timetableId } }),
      ),
    schedule: (query: ScheduleQuery) =>
      read(keys.schedule(query), () => serverGet('/schedule', { query })),
    ownRoutine: (query: DayRange) =>
      read(keys.ownRoutine(query), () => serverGet('/me/routine', { query })),
    coverDay: (date: string) =>
      read(keys.coverDay(date), () => serverGet('/cover-assignments/day', { query: { date } })),
    syllabuses: (yearId: string | undefined) =>
      read(keys.syllabuses(yearId), () => serverGet('/curriculums', { query: { yearId } })),
    syllabus: (curriculumId: string) =>
      read(keys.syllabus(curriculumId), () =>
        serverGet('/curriculums/{curriculumId}', { path: { curriculumId } }),
      ),
  };
}
