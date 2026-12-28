import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { CaseQuery, ClearanceQuery, MeetingQuery } from '@/api/services/discipline';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for the pages about discipline. */
export function disciplineReads(session: Session) {
  const context = queryKeys(cacheContext(session));
  const keys = context.admin.discipline;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  return {
    overview: read(keys.overview, () => serverGet('/discipline/overview')),
    courses: read(keys.courses, () => serverGet('/discipline/courses')),
    cases: (query: CaseQuery) =>
      read(keys.cases(query), () => serverGet('/discipline/cases', { query })),
    case: (caseId: string) =>
      read(keys.case(caseId), () => serverGet('/discipline/cases/{caseId}', { path: { caseId } })),
    meetings: (query: MeetingQuery) =>
      read(keys.meetings(query), () => serverGet('/discipline/meetings', { query })),
    clearance: (query: ClearanceQuery) =>
      read(keys.clearance(query), () => serverGet('/discipline/clearance', { query })),
    messages: read(context.own.messages, () => serverGet('/me/discipline')),
  };
}
