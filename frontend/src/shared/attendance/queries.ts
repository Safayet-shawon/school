'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  attendanceService,
  type AttendanceQuery,
  type CorrectionQuery,
  type RegisterQuery,
} from '@/api/services/teaching';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().admin.teaching;

/** The old answer stays in sight while the next week or filter is loading. */
const steady = { placeholderData: keepPreviousData } as const;

export function useRegisters(query: RegisterQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.registers(query),
    queryFn: ({ signal }) => attendanceService.registers(query, signal),
    ...steady,
  });
}

export function useRegister(sessionId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.register(sessionId),
    queryFn: ({ signal }) => attendanceService.register(sessionId, signal),
  });
}

export function useCorrections(query: CorrectionQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.corrections(query),
    queryFn: ({ signal }) => attendanceService.corrections(query, signal),
    ...steady,
  });
}

export function useDailyAttendance(date: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.daily(date),
    queryFn: ({ signal }) => attendanceService.daily(date, signal),
    ...steady,
  });
}

export function useAttendanceSummary(query: AttendanceQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.summary(query),
    queryFn: ({ signal }) => attendanceService.summary(query, signal),
    ...steady,
  });
}

export function useStudentAttendance(studentId: string, query: AttendanceQuery) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.student(studentId, query),
    queryFn: ({ signal }) => attendanceService.student(studentId, query, signal),
  });
}
