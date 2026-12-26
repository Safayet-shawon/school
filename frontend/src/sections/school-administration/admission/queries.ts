'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { publicKeys } from '@/api/query-keys';
import { admissionsService } from '@/api/services/admissions';
import type {
  AdmissionCycle,
  AdmissionCycleInput,
  Application,
  EnrollmentInput,
  StatusChange,
} from '@/api/types';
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

export function useApplication(id: string) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.application(id),
    queryFn: ({ signal }) => admissionsService.application(id, signal),
  });
}

/**
 * One change to one application. The version on screen goes along with it, so a
 * decision never lands on something the reader has not seen.
 */
export function useApplicationChange({ id, version }: Pick<Application, 'id' | 'version'>) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refresh = useRefreshAdmin();
  return useMutation({
    mutationFn: (send: (id: string, version: number) => Promise<Application>) => send(id, version),
    onSuccess: (next) => {
      client.setQueryData(keys.admin.application(id), next);
      void refresh();
    },
  });
}

/** What an accepted application can be enrolled into, read fresh every time. */
export function useEnrollmentOptions(id: string, ready: boolean) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.enrollmentOptions(id),
    queryFn: ({ signal }) => admissionsService.enrollmentOptions(id, signal),
    enabled: ready,
  });
}

export function useEnroll(id: string) {
  const refresh = useRefreshAdmin();
  return useMutation({
    mutationFn: (body: EnrollmentInput) => admissionsService.enroll(id, body),
    onSuccess: () => void refresh(),
  });
}
