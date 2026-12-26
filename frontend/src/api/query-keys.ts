import type { ApprovalQuery } from './services/approvals';
import type { NoticeQuery } from './services/notices';
import type { ShiftFilter } from './types';

/**
 * Every key starts with the institution and the person, so one person's cached
 * records can never be shown to another, or at another school.
 */
export const queryKeys = (context: string) => {
  const dashboard = [context, 'dashboard'] as const;
  const approvals = [context, 'approvals'] as const;
  const notices = [context, 'notices'] as const;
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
    notifications: [context, 'notifications'] as const,
  };
};

export type QueryKeys = ReturnType<typeof queryKeys>;
