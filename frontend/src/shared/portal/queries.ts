'use client';

import { useQuery } from '@tanstack/react-query';
import { ownResultsService } from '@/api/services/examinations';
import type { DayRange } from '@/api/services/planning';
import { portalService, type OwnAttendanceQuery, type OwnReportQuery } from '@/api/services/portal';
import { ownRecordService } from '@/api/services/students';
import { useHasModule, useQueryKeys } from '@/platform/workspace-context';
import { useWho } from './who';

/**
 * No query here keeps the answer to an earlier question on screen while it waits. Another
 * child or another week starts empty, so figures never stand under the wrong name.
 */

/** The date and the time of the school. The clock of the device may be wrong. */
export function useSchoolDay() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.own.schoolDay,
    queryFn: ({ signal }) => portalService.schoolDay(signal),
  });
}

export function useFamilyCalendar(range: DayRange) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.own.calendar(range),
    queryFn: ({ signal }) => portalService.calendar(range, signal),
  });
}

export function useChildren() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.own.children,
    queryFn: ({ signal }) => ownRecordService.children(signal),
  });
}

export function useOwnRecord() {
  const keys = useQueryKeys();
  const { studentId, own } = useWho();
  return useQuery({
    queryKey: own ? keys.own.student : keys.own.child(studentId),
    queryFn: ({ signal }) =>
      own ? ownRecordService.student(signal) : ownRecordService.child(studentId, signal),
  });
}

function usePortal() {
  const { studentId } = useWho();
  return { studentId, keys: useQueryKeys().own.portal(studentId) };
}

export function useOwnRoutine(range: DayRange) {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.routine(range),
    queryFn: ({ signal }) => portalService.routine(studentId, range, signal),
  });
}

export function useOwnHomework() {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.homework,
    queryFn: ({ signal }) => portalService.homework(studentId, signal),
  });
}

export function useOwnSubjects() {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.subjects,
    queryFn: ({ signal }) => portalService.subjects(studentId, signal),
  });
}

export function useOwnAttendance(query: OwnAttendanceQuery) {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.attendance(query),
    queryFn: ({ signal }) => portalService.attendance(studentId, query, signal),
  });
}

export function useOwnExams() {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.exams,
    queryFn: ({ signal }) => portalService.exams(studentId, signal),
    enabled: useHasModule()('examinations'),
  });
}

export function useOwnAdmitCard(examId: string) {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.admitCard(examId),
    queryFn: ({ signal }) => portalService.admitCard(studentId, examId, signal),
  });
}

/** Published results only. The API leaves out everything that is not published yet. */
export function useOwnResults() {
  const keys = useQueryKeys();
  const { studentId, own } = useWho();
  return useQuery({
    queryKey: own ? keys.own.results : keys.own.childResults(studentId),
    queryFn: ({ signal }) =>
      own ? ownResultsService.student(signal) : ownResultsService.child(studentId, signal),
  });
}

export function useOwnSupport() {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.support,
    queryFn: ({ signal }) => portalService.support(studentId, signal),
  });
}

export function useOwnReport(query: OwnReportQuery) {
  const { studentId, keys } = usePortal();
  return useQuery({
    queryKey: keys.report(query),
    queryFn: ({ signal }) => portalService.report(studentId, query, signal),
  });
}
