'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { publicKeys } from '@/api/query-keys';
import { admissionsService } from '@/api/services/admissions';
import type { AdmissionCycle, AdmissionCycleInput, StatusChange } from '@/api/types';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useRefreshAdmin } from '../kit/queries';

export function useCycles() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.cycles,
    queryFn: ({ signal }) => admissionsService.cycles(signal),
  });
}

/** After a change the public page of this school has to be asked again as well. */
function useRefreshCycles() {
  const refresh = useRefreshAdmin();
  const client = useQueryClient();
  const institutionId = useWorkspace().institution.id;
  return () =>
    Promise.all([
      refresh(),
      client.invalidateQueries({ queryKey: publicKeys(institutionId).admissions }),
    ]);
}

export function useSaveCycle() {
  const onSuccess = useRefreshCycles();
  return useMutation({
    mutationFn: ({ cycle, input }: { cycle: AdmissionCycle | null; input: AdmissionCycleInput }) =>
      cycle
        ? admissionsService.updateCycle(cycle.id, { ...input, version: cycle.version })
        : admissionsService.createCycle(input),
    onSuccess,
  });
}

export function useCycleStatus() {
  const onSuccess = useRefreshCycles();
  return useMutation({
    mutationFn: ({ id, ...change }: StatusChange & { id: string }) =>
      admissionsService.setCycleStatus(id, change),
    onSuccess,
  });
}
