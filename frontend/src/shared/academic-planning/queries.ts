'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  type UseQueryOptions,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import {
  academicOverviewService,
  coversService,
  curriculumService,
  periodsService,
  planningService,
  schedulesService,
  timetablesService,
  type CoverQuery,
  type DayRange,
  type HomeworkQuery,
  type OverviewQuery,
  type PlanQuery,
  type ScheduleQuery,
  type TimetableQuery,
} from '@/api/services/planning';
import { useQueryKeys } from '@/platform/workspace-context';
import { useRefreshAdmin } from '@/shared/records/reference';

const useKeys = () => useQueryKeys().admin.planning;

/** The old answer stays in sight while the next week or filter is loading. */
const steady = { placeholderData: keepPreviousData } as const;

export function useAcademicOverview(query: OverviewQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.overview(query),
    queryFn: ({ signal }) => academicOverviewService.get(query, signal),
    ...steady,
  });
}

export function usePeriodTemplates(yearId?: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.templates(yearId),
    queryFn: ({ signal }) => periodsService.templates(yearId, signal),
  });
}

export function useSchedulingSettings() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.settings,
    queryFn: ({ signal }) => periodsService.settings(signal),
  });
}

export function useWeeklyNeeds(yearId?: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.needs(yearId),
    queryFn: ({ signal }) => periodsService.needs(yearId, signal),
  });
}

export function useAvailability() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.availability,
    queryFn: ({ signal }) => periodsService.availability(signal),
  });
}

export function useTimetables(query: TimetableQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.timetables(query),
    queryFn: ({ signal }) => timetablesService.list(query, signal),
    ...steady,
  });
}

export function useTimetable(timetableId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.timetable(timetableId),
    queryFn: ({ signal }) => timetablesService.get(timetableId, signal),
  });
}

export function useOccupancy(timetableId: string, enabled: boolean) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.occupancy(timetableId),
    queryFn: ({ signal }) => timetablesService.occupancy(timetableId, signal),
    enabled,
  });
}

export function useSchedule(query: ScheduleQuery, options: Pick<UseQueryOptions, 'enabled'> = {}) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.schedule(query),
    queryFn: ({ signal }) => schedulesService.schedule(query, signal),
    enabled: options.enabled as boolean | undefined,
    ...steady,
  });
}

export function useOwnRoutine(query: DayRange) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.ownRoutine(query),
    queryFn: ({ signal }) => schedulesService.own(query, signal),
    ...steady,
  });
}

export function useCoverDay(date: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.coverDay(date),
    queryFn: ({ signal }) => coversService.day(date, signal),
    ...steady,
  });
}

export function useCovers(query: CoverQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.covers(query),
    queryFn: ({ signal }) => coversService.list(query, signal),
    ...steady,
  });
}

export function useCoverOptions(lessonId: string | null) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.coverOptions(lessonId ?? ''),
    queryFn: ({ signal }) => coversService.options(lessonId!, signal),
    enabled: lessonId !== null,
  });
}

export function useSyllabuses(yearId?: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.syllabuses(yearId),
    queryFn: ({ signal }) => curriculumService.list(yearId, signal),
    ...steady,
  });
}

export function useSyllabus(curriculumId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.syllabus(curriculumId),
    queryFn: ({ signal }) => curriculumService.get(curriculumId, signal),
  });
}

export function useSyllabusProgress(curriculumId: string, sectionId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.progress(curriculumId, sectionId),
    queryFn: ({ signal }) => curriculumService.progress(curriculumId, sectionId, signal),
    ...steady,
  });
}

export function usePlanningOptions() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.options,
    queryFn: ({ signal }) => planningService.options(signal),
  });
}

export function usePlanningCalendar(query: DayRange, enabled = true) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.calendar(query),
    queryFn: ({ signal }) => planningService.calendar(query, signal),
    enabled,
    ...steady,
  });
}

export function useLessonPlans(query: PlanQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.lessonPlans(query),
    queryFn: ({ signal }) => planningService.lessonPlans(query, signal),
    ...steady,
  });
}

export function useHomework(query: HomeworkQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.homework(query),
    queryFn: ({ signal }) => planningService.homework(query, signal),
    ...steady,
  });
}

/**
 * Sends one change. Everything that may follow from it is read again afterwards. When the answer
 * is the changed record itself, `record` says where the page keeps it: the next step then starts
 * from the new version, also when reading everything again takes a while.
 */
export function useChange<Value, Result>(
  send: (value: Value) => Promise<Result>,
  record?: QueryKey | ((result: Result) => QueryKey),
) {
  const refresh = useRefreshAdmin();
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    // Not awaited: the answer of the change itself is enough to go on with.
    onSuccess: (result) => {
      if (record) {
        client.setQueryData(typeof record === 'function' ? record(result) : record, result);
      }
      void refresh();
    },
  });
}
