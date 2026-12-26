import 'server-only';
import { cache } from 'react';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import { recordPaths, type RecordKey, type RecordQuery } from '@/api/services/records';
import type { AcademicReference, Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** Read once per request, because several lists open with the active year chosen. */
const reference = cache(() => serverGet('/academics/reference'));

export const readReference = (): Promise<AcademicReference | null> => reference().catch(() => null);

/** What the server can prepare for the administration screens. */
export function adminReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin;
  return {
    reference: { queryKey: keys.reference, queryFn: reference },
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
    imports: (page: number, pageSize: number): ServerRead => ({
      queryKey: keys.imports(page),
      queryFn: () => serverGet('/imports', { query: { page, pageSize } }),
    }),
    audit: (query: Parameters<typeof keys.audit>[0]): ServerRead => ({
      queryKey: keys.audit(query),
      queryFn: () => serverGet('/audit', { query }),
    }),
  };
}
