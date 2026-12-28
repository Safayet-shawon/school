import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { Institution, OwnSchoolDay, Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';
import { examinationReads } from '../examinations/reads';
import { ownReads } from '../student-records/own-reads';
import { firstRanges } from './ranges';

/**
 * What the server can prepare about one student. Every read goes to the API with the session of
 * the reader, so a child without a verified link is refused here just as in the browser.
 */
export function portalReads(session: Session, studentId = 'self') {
  const { own } = queryKeys(cacheContext(session));
  const keys = own.portal(studentId);
  const path = { studentId };
  const self = studentId === 'self';
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  const about = '/me/students/{studentId}';
  const routine = (range: { from: string; to: string }) =>
    read(keys.routine(range), () => serverGet(`${about}/routine`, { path, query: range }));
  const attendance = (range: { from: string; to: string }) =>
    read(keys.attendance(range), () => serverGet(`${about}/attendance`, { path, query: range }));
  const calendar = (range: { from: string; to: string }) =>
    read(own.calendar(range), () => serverGet('/me/calendar', { query: range }));
  return {
    record: self ? ownReads(session).student : ownReads(session).child(studentId),
    children: ownReads(session).children,
    homework: read(keys.homework, () => serverGet(`${about}/homework`, { path })),
    subjects: read(keys.subjects, () => serverGet(`${about}/subjects`, { path })),
    exams: read(keys.exams, () => serverGet(`${about}/examinations`, { path })),
    admitCard: (examId: string) =>
      read(keys.admitCard(examId), () =>
        serverGet(`${about}/examinations/{examId}/admit-card`, { path: { studentId, examId } }),
      ),
    results: self
      ? examinationReads(session).ownResults
      : examinationReads(session).childResults(studentId),
    support: read(keys.support, () => serverGet(`${about}/support`, { path })),
    requests: read(own.requests, () => serverGet('/me/requests')),
    messages: read(own.messages, () => serverGet('/me/discipline')),
    /** Reads that need the date of the school first. */
    on: (day: OwnSchoolDay | null, { weekStartsOn }: Pick<Institution, 'weekStartsOn'>) => {
      if (!day) return null;
      const today = day.date;
      const report = { period: 'week', on: today } as const;
      return {
        day: read(own.schoolDay, () => Promise.resolve(day)),
        nextLessons: routine(firstRanges.nextLessons(today)),
        week: routine(firstRanges.week(today, weekStartsOn)),
        month: attendance(firstRanges.month(today)),
        lately: attendance(firstRanges.lately(today)),
        calendar: calendar(firstRanges.ahead(today)),
        year: calendar(firstRanges.year(today)),
        report: read(keys.report(report), () =>
          serverGet(`${about}/report`, { path, query: report }),
        ),
      };
    },
  };
}

/** The date of the school, or nothing when the API refuses. The page then asks by itself. */
export const readSchoolDay = (): Promise<OwnSchoolDay | null> =>
  serverGet('/me/school-day').catch(() => null);
