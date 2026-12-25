'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { dashboardService } from '@/api/services/dashboard';
import type { ShiftFilter } from '@/api/types';

export const useSummary = () =>
  useQuery({
    queryKey: queryKeys.dashboard.summary,
    queryFn: ({ signal }) => dashboardService.summary(signal),
  });

export const useAttendance = (shift: ShiftFilter) =>
  useQuery({
    queryKey: queryKeys.dashboard.attendance(shift),
    queryFn: ({ signal }) => dashboardService.attendance(shift, signal),
    placeholderData: keepPreviousData,
  });

export const useActivity = () =>
  useQuery({
    queryKey: queryKeys.dashboard.activity,
    queryFn: ({ signal }) => dashboardService.activity(signal),
  });

export function useAssignCover() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: dashboardService.assignCover,
    onSuccess: (day) => {
      client.setQueryData(queryKeys.dashboard.schoolDay, day);
      return client.invalidateQueries({ queryKey: queryKeys.dashboard.activity });
    },
  });
}
