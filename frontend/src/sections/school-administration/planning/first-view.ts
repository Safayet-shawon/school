import type { OverviewQuery, TimetableQuery } from '@/api/services/planning';

type Values = Record<string, string | undefined>;

const pick = (values: Values, keys: readonly string[]) =>
  Object.fromEntries(keys.flatMap((key) => (values[key] ? [[key, values[key]]] : [])));

/** The filters of the overview, kept in its address and read by the server as well. */
export const overviewKeys = [
  'yearId',
  'termId',
  'campusId',
  'shiftId',
  'classId',
  'groupId',
  'sectionId',
] as const;

export const overviewView = (values: Values, activeYearId: string | null): OverviewQuery => ({
  ...(activeYearId ? { yearId: activeYearId } : {}),
  ...pick(values, overviewKeys),
});

export const timetableKeys = [
  'yearId',
  'campusId',
  'shiftId',
  'classId',
  'sectionId',
  'state',
] as const;

export const timetablesView = (values: Values, activeYearId: string | null): TimetableQuery => {
  const page = Number(values.page);
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: 10,
    ...(activeYearId ? { yearId: activeYearId } : {}),
    ...pick(values, timetableKeys),
  };
};
