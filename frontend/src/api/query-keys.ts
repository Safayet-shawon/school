import type {
  AssignmentQuery,
  AuditQuery,
  ImportSubject,
  MemberQuery,
} from './services/administration';
import type { ApplicationQuery } from './services/admissions';
import type { ApprovalQuery } from './services/approvals';
import type { NoticeQuery } from './services/notices';
import type { RecordKey, RecordQuery } from './services/records';
import type { GuardianQuery, PromotionQuery, StudentQuery } from './services/students';
import type { ShiftFilter } from './types';

/**
 * Every key starts with the institution and the person, so one person's cached
 * records can never be shown to another, or at another school.
 */
export const queryKeys = (context: string) => {
  const dashboard = [context, 'dashboard'] as const;
  const approvals = [context, 'approvals'] as const;
  const notices = [context, 'notices'] as const;
  // The school's own records point at each other, so one change can touch several lists.
  const admin = [context, 'admin'] as const;
  return {
    dashboard: {
      all: dashboard,
      summary: [...dashboard, 'summary'] as const,
      schoolDay: [...dashboard, 'school-day'] as const,
      attendance: (shift: ShiftFilter) => [...dashboard, 'attendance', shift] as const,
      activity: [...dashboard, 'activity'] as const,
    },
    approvals: {
      all: approvals,
      list: (query: ApprovalQuery) => [...approvals, query] as const,
    },
    notices: {
      all: notices,
      list: (query: NoticeQuery) => [...notices, query] as const,
    },
    admin: {
      all: admin,
      records: (key: RecordKey, query: RecordQuery) => [...admin, 'records', key, query] as const,
      dependencies: (resource: string, id: string) =>
        [...admin, 'dependencies', resource, id] as const,
      reference: [...admin, 'reference'] as const,
      readiness: [...admin, 'readiness'] as const,
      settings: [...admin, 'settings'] as const,
      policies: [...admin, 'policies'] as const,
      members: (query: MemberQuery) => [...admin, 'members', query] as const,
      member: (id: string) => [...admin, 'member', id] as const,
      linkable: [...admin, 'linkable'] as const,
      roles: [...admin, 'roles'] as const,
      assignments: (query: AssignmentQuery) => [...admin, 'assignments', query] as const,
      imports: (about: ImportSubject, page: number) => [...admin, 'imports', about, page] as const,
      audit: (query: AuditQuery) => [...admin, 'audit', query] as const,
      admissionOverview: (yearId: string | undefined) =>
        [...admin, 'admission-overview', yearId ?? null] as const,
      cycles: [...admin, 'cycles'] as const,
      applications: (query: ApplicationQuery) => [...admin, 'applications', query] as const,
      application: (id: string) => [...admin, 'application', id] as const,
      enrollmentOptions: (id: string) => [...admin, 'enrollment-options', id] as const,
      enrollmentRules: [...admin, 'enrollment-rules'] as const,
      students: (query: StudentQuery) => [...admin, 'students', query] as const,
      student: (id: string) => [...admin, 'student', id] as const,
      studentHistory: (id: string, page: number) =>
        [...admin, 'student', id, 'history', page] as const,
      registration: (id: string) => [...admin, 'student', id, 'registration'] as const,
      guardianLinks: (query: GuardianQuery) => [...admin, 'guardian-links', query] as const,
      promotions: (query: PromotionQuery) => [...admin, 'promotions', query] as const,
      promotion: (id: string) => [...admin, 'promotion', id] as const,
      candidates: (sectionId: string, toYearId: string) =>
        [...admin, 'candidates', sectionId, toYearId] as const,
    },
    /** What a student or a guardian reads. Never shares a key with what staff read. */
    own: {
      student: [context, 'own', 'student'] as const,
      children: [context, 'own', 'children'] as const,
      child: (id: string) => [context, 'own', 'child', id] as const,
    },
    notifications: [context, 'notifications'] as const,
  };
};

/** For pages without an account. They hold nothing about a person. */
export const publicKeys = (institutionId: string) => ({
  admissions: ['public', institutionId, 'admissions'] as const,
});

export type QueryKeys = ReturnType<typeof queryKeys>;
