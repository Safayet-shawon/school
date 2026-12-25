'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { dashboardService } from '@/api/services/dashboard';

/** Today's periods and the school's own date, which more than one section needs. */
export const useSchoolDay = () =>
  useQuery({
    queryKey: queryKeys.dashboard.schoolDay,
    queryFn: ({ signal }) => dashboardService.schoolDay(signal),
  });
