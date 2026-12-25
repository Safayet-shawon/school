import type { ShiftFilter } from './types';
import type { ApprovalQuery } from './services/approvals';
import type { NoticeQuery } from './services/notices';

export const queryKeys = {
  dashboard: {
    all: ['dashboard'] as const,
    summary: ['dashboard', 'summary'] as const,
    schoolDay: ['dashboard', 'school-day'] as const,
    attendance: (shift: ShiftFilter) => ['dashboard', 'attendance', shift] as const,
    activity: ['dashboard', 'activity'] as const,
  },
  approvals: {
    all: ['approvals'] as const,
    list: (query: ApprovalQuery) => ['approvals', query] as const,
  },
  notices: {
    all: ['notices'] as const,
    list: (query: NoticeQuery) => ['notices', query] as const,
  },
  notifications: ['notifications'] as const,
};
