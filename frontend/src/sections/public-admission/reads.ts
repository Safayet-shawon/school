import 'server-only';
import { publicKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { ServerRead } from '@/api/prefetched';

/** The first view of the public pages, sent along with the page. */
export const admissionsRead = (institutionId: string): ServerRead => ({
  queryKey: publicKeys(institutionId).admissions,
  queryFn: () => serverGet('/public/admissions'),
});
