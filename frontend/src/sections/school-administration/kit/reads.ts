import 'server-only';
import { cache } from 'react';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { ImportSubject } from '@/api/services/administration';
import type { ApplicationQuery } from '@/api/services/admissions';
import { recordPaths, type RecordKey, type RecordQuery } from '@/api/services/records';
import type { GuardianRequestQuery } from '@/api/services/portal';
import type { GuardianQuery, PromotionQuery, StudentQuery } from '@/api/services/students';
import type { AcademicReference, Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** Read once per request, because several lists open with the active year chosen. */
const reference = cache(() => serverGet('/academics/reference'));

export const readReference = (): Promise<AcademicReference | null> => reference().catch(() => null);

/** What the server can prepare for the administration screens. */
export function adminReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin;
  return {
    // Called without the argument of the query client. With it, the answer would not be found
    // again, and every page would ask a second time and wait for it.
    reference: { queryKey: keys.reference, queryFn: () => reference() },
    readiness: { queryKey: keys.readiness, queryFn: () => serverGet('/academics/readiness') },
    settings: { queryKey: keys.settings, queryFn: () => serverGet('/institution/settings') },
    policies: { queryKey: keys.policies, queryFn: () => serverGet('/policies') },
    roles: { queryKey: keys.roles, queryFn: () => serverGet('/access/roles') },
    records: (key: RecordKey, query: RecordQuery): ServerRead => ({
      queryKey: keys.records(key, query),
      queryFn: () => serverGet(recordPaths[key] as '/campuses', { query }),
    }),
    members: (query: Parameters<typeof keys.members>[0]): ServerRead => ({
      queryKey: keys.members(query),
      queryFn: () => serverGet('/members', { query }),
    }),
    member: (memberId: string): ServerRead => ({
      queryKey: keys.member(memberId),
      queryFn: () => serverGet('/members/{memberId}', { path: { memberId } }),
    }),
    assignments: (query: Parameters<typeof keys.assignments>[0]): ServerRead => ({
      queryKey: keys.assignments(query),
      queryFn: () => serverGet('/access/assignments', { query }),
    }),
    imports: (about: ImportSubject, page: number, pageSize: number): ServerRead => ({
      queryKey: keys.imports(about, page),
      queryFn: () => serverGet('/imports', { query: { about, page, pageSize } }),
    }),
    admissionOverview: (yearId: string | undefined): ServerRead => ({
      queryKey: keys.admissionOverview(yearId),
      queryFn: () => serverGet('/admissions/overview', { query: { yearId } }),
    }),
    cycles: {
      queryKey: keys.cycles,
      queryFn: () => serverGet('/admissions/cycles', { query: { page: 1, pageSize: 50 } }),
    },
    applications: (query: ApplicationQuery): ServerRead => ({
      queryKey: keys.applications(query),
      queryFn: () => serverGet('/admissions/applications', { query }),
    }),
    application: (applicationId: string): ServerRead => ({
      queryKey: keys.application(applicationId),
      queryFn: () =>
        serverGet('/admissions/applications/{applicationId}', { path: { applicationId } }),
    }),
    enrollmentOptions: (applicationId: string): ServerRead => ({
      queryKey: keys.enrollmentOptions(applicationId),
      queryFn: () =>
        serverGet('/admissions/applications/{applicationId}/enrollment', {
          path: { applicationId },
        }),
    }),
    enrollmentRules: {
      queryKey: keys.enrollmentRules,
      queryFn: () => serverGet('/enrollment-rules'),
    },
    students: (query: StudentQuery): ServerRead => ({
      queryKey: keys.students(query),
      queryFn: () => serverGet('/students', { query }),
    }),
    student: (studentId: string): ServerRead => ({
      queryKey: keys.student(studentId),
      queryFn: () => serverGet('/students/{studentId}', { path: { studentId } }),
    }),
    registration: (studentId: string): ServerRead => ({
      queryKey: keys.registration(studentId),
      queryFn: () => serverGet('/students/{studentId}/registration', { path: { studentId } }),
    }),
    guardianLinks: (query: GuardianQuery): ServerRead => ({
      queryKey: keys.guardianLinks(query),
      queryFn: () => serverGet('/guardian-links', { query }),
    }),
    guardianRequests: (query: GuardianRequestQuery): ServerRead => ({
      queryKey: keys.guardianRequests(query),
      queryFn: () => serverGet('/guardian-requests', { query }),
    }),
    promotions: (query: PromotionQuery): ServerRead => ({
      queryKey: keys.promotions(query),
      queryFn: () => serverGet('/promotions', { query }),
    }),
    promotion: (promotionId: string): ServerRead => ({
      queryKey: keys.promotion(promotionId),
      queryFn: () => serverGet('/promotions/{promotionId}', { path: { promotionId } }),
    }),
    audit: (query: Parameters<typeof keys.audit>[0]): ServerRead => ({
      queryKey: keys.audit(query),
      queryFn: () => serverGet('/audit', { query }),
    }),
  };
}
