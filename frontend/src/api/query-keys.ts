import type { AssignmentQuery, AuditQuery, MemberQuery } from './services/administration';
import type { ApprovalQuery } from './services/approvals';
import type { NoticeQuery } from './services/notices';
import type { RecordKey, RecordQuery } from './services/records';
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
      imports: (page: number) => [...admin, 'imports', page] as const,
      audit: (query: AuditQuery) => [...admin, 'audit', query] as const,
    },
    notifications: [context, 'notifications'] as const,
  };
};

export type QueryKeys = ReturnType<typeof queryKeys>;
