'use client';

import { useQuery } from '@tanstack/react-query';
import { publicKeys } from '@/api/query-keys';
import { publicAdmissionsService } from '@/api/services/admissions';

/** What the school offers now. The only thing these pages keep in a cache: it names nobody. */
export const useAdmissions = (institutionId: string) =>
  useQuery({
    queryKey: publicKeys(institutionId).admissions,
    queryFn: ({ signal }) => publicAdmissionsService.open(signal),
  });
