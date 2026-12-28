'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import {
  disciplineService,
  type CaseQuery,
  type ClearanceQuery,
  type CourseQuery,
  type DisciplineReportQuery,
  type MeetingQuery,
  type TaskQuery,
} from '@/api/services/discipline';
import { useQueryKeys } from '@/platform/workspace-context';

export const useDisciplineKeys = () => useQueryKeys().admin.discipline;
const steady = { placeholderData: keepPreviousData } as const;

/** Whether a review is due changes with the day, so an open page asks again now and then. */
const refetchInterval = 5 * 60_000;

export function useDisciplineOverview(enabled = true) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.overview,
    queryFn: ({ signal }) => disciplineService.overview(signal),
    refetchInterval,
    enabled,
  });
}

export function useCases(query: CaseQuery) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.cases(query),
    queryFn: ({ signal }) => disciplineService.cases(query, signal),
    ...steady,
  });
}

export function useCase(id: string) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.case(id),
    queryFn: ({ signal }) => disciplineService.case(id, signal),
  });
}

export function useDisciplineCourses() {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.courses,
    queryFn: ({ signal }) => disciplineService.courses(signal),
  });
}

export function useDisciplineCourse(sectionId: string | undefined, query: CourseQuery) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.course(sectionId ?? '', query),
    queryFn: ({ signal }) => disciplineService.course(sectionId!, query, signal),
    enabled: Boolean(sectionId) && query.date !== '',
  });
}

export function useCorrectiveTasks(query: TaskQuery, enabled = true) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.tasks(query),
    queryFn: ({ signal }) => disciplineService.tasks(query, signal),
    refetchInterval,
    enabled,
    ...steady,
  });
}

export function useMeetings(query: MeetingQuery) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.meetings(query),
    queryFn: ({ signal }) => disciplineService.meetings(query, signal),
    ...steady,
  });
}

export function useDisciplineReport(query: DisciplineReportQuery) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.report(query),
    queryFn: ({ signal }) => disciplineService.figures(query, signal),
    ...steady,
  });
}

export function useClearance(query: ClearanceQuery) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.clearance(query),
    queryFn: ({ signal }) => disciplineService.clearance(query, signal),
    ...steady,
  });
}

export function useStudentDiscipline(studentId: string) {
  const keys = useDisciplineKeys();
  return useQuery({
    queryKey: keys.student(studentId),
    queryFn: ({ signal }) => disciplineService.student(studentId, signal),
  });
}

/** Works on plain http as well, where crypto.randomUUID does not exist. */
const newKey = () =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/**
 * Gives a request its key. Sending the same words again, after a lost connection or a second
 * press, uses the same key, so the school's records hold it once.
 */
export function useSubmissionKey() {
  const attempt = useRef({ print: '', key: '' });
  return useCallback((content: unknown) => {
    const print = JSON.stringify(content);
    if (attempt.current.print !== print) attempt.current = { print, key: newKey() };
    return attempt.current.key;
  }, []);
}
