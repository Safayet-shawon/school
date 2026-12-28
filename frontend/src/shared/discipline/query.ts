import type { CaseQuery, ClearanceQuery, MeetingQuery } from '@/api/services/discipline';
import type { queryFromAddress } from '@/shared/records/first-view';

export type DisciplineBase = '/teacher/discipline' | '/admin/discipline' | '/leadership/discipline';

export const placeKeys = ['yearId', 'campusId', 'shiftId', 'classId', 'sectionId'] as const;
export const caseKeys = ['view', 'state', 'level', 'from', 'to', ...placeKeys] as const;
export const clearanceKeys = ['state', 'shiftId', 'classId', 'sectionId'] as const;

type Address = ReturnType<typeof queryFromAddress> & Record<string, string | number | undefined>;

/** The address speaks of "q" and only knows words. The API asks for a search and a number. */
export function caseQueryOf({ q, level, ...rest }: Address): CaseQuery {
  const chosen = ['1', '2', '3', '4'].includes(String(level)) ? Number(level) : undefined;
  return {
    ...rest,
    ...(q ? { search: String(q) } : {}),
    ...(chosen ? { level: chosen } : {}),
  } as CaseQuery;
}
export const clearanceQueryOf = ({ q, ...rest }: Address) =>
  ({ ...rest, ...(q ? { search: String(q) } : {}) }) as ClearanceQuery;
export const meetingQueryOf = (address: Address) => address as MeetingQuery;
