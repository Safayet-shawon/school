'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardService } from '@/api/services/dashboard';
import type { ShiftFilter } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';

export const useSummary = () => {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.dashboard.summary,
    queryFn: ({ signal }) => dashboardService.summary(signal),
  });
};

export const useAttendance = (shift: ShiftFilter) => {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.dashboard.attendance(shift),
    queryFn: ({ signal }) => dashboardService.attendance(shift, signal),
    placeholderData: keepPreviousData,
  });
};

export const useActivity = () => {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.dashboard.activity,
    queryFn: ({ signal }) => dashboardService.activity(signal),
  });
};

export function useAssignCover() {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: dashboardService.assignCover,
    onSuccess: (day) => {
      client.setQueryData(keys.dashboard.schoolDay, day);
      return client.invalidateQueries({ queryKey: keys.dashboard.activity });
    },
  });
}
