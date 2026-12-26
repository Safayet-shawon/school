import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';
import { canEverywhere } from '@/platform/access/permissions';
import { firstNotices, noticeViewFor } from './first-view';

export function noticesRead(session: Session): ServerRead {
  const query = {
    view: noticeViewFor(canEverywhere(session, 'notices.publish')),
    ...firstNotices,
  };
  return {
    queryKey: queryKeys(cacheContext(session)).notices.list(query),
    queryFn: () => serverGet('/notices', { query }),
  };
}
