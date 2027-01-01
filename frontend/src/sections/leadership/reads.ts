import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { CommunicationQuery, DeliveryQuery } from '@/api/services/communications';
import type { ApprovalCentreQuery, LeadershipQuery } from '@/api/services/leadership';
import type { LeadershipArea, Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server prepares for these pages. The names are the ones in both `queries.ts`. */
export function leadershipReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.leadership;
  const list = (name: string, query: object, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.list(name, query),
    queryFn,
  });
  return {
    overview: (query: LeadershipQuery) =>
      list('overview', query, () => serverGet('/leadership/overview', { query })),
    report: (area: LeadershipArea, query: LeadershipQuery) =>
      list(`report:${area}`, query, () =>
        serverGet('/leadership/reports/{area}', { path: { area }, query }),
      ),
    approvals: (query: ApprovalCentreQuery) =>
      list('approvals', query, () => serverGet('/approval-centre', { query })),
    options: list('options', {}, () => serverGet('/communications/options')),
    notices: (query: CommunicationQuery) =>
      list('notices', query, () => serverGet('/communications/notices', { query })),
    notice: (noticeId: string): ServerRead => ({
      queryKey: keys.one('notices', noticeId),
      queryFn: () => serverGet('/communications/notices/{noticeId}', { path: { noticeId } }),
    }),
    deliveries: (query: DeliveryQuery) =>
      list('deliveries', query, () => serverGet('/communications/deliveries', { query })),
  };
}
