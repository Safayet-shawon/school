'use client';

import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '@/api/services/dashboard';
import { useQueryKeys } from '@/platform/workspace-context';

/** Today's periods and the school's own date, which more than one section needs. */
export const useSchoolDay = () => {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.dashboard.schoolDay,
    queryFn: ({ signal }) => dashboardService.schoolDay(signal),
  });
};
