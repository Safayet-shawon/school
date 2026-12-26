import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';
import { canEverywhere, reachesShift } from '@/platform/access/permissions';
import { noticesRead } from '@/shared/notices/reads';
import { firstApprovals } from './first-view';

/** Everything the first view of the overview shows, limited to what this person may see. */
export function dashboardReads(session: Session): ServerRead[] {
  const keys = queryKeys(cacheContext(session));
  const reads: (ServerRead | false)[] = [
    { queryKey: keys.dashboard.schoolDay, queryFn: () => serverGet('/dashboard/school-day') },
    { queryKey: keys.dashboard.summary, queryFn: () => serverGet('/dashboard/summary') },
    { queryKey: keys.dashboard.activity, queryFn: () => serverGet('/activity') },
    reachesShift(session, 'attendance.view', 'all') && {
      queryKey: keys.dashboard.attendance('all'),
      queryFn: () => serverGet('/dashboard/attendance', { query: { shift: 'all' } }),
    },
    canEverywhere(session, 'approvals.view') && {
      queryKey: keys.approvals.list(firstApprovals),
      queryFn: () => serverGet('/approvals', { query: firstApprovals }),
    },
    canEverywhere(session, 'notices.view') && noticesRead(session),
  ];
  return reads.filter((read) => read !== false);
}
