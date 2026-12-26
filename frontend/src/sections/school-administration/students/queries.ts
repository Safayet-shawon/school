'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { studentsService } from '@/api/services/students';
import type { StudentProfile } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';
import { useRefreshAdmin } from '../kit/queries';

export function useStudent(id: string) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.student(id),
    queryFn: ({ signal }) => studentsService.get(id, signal),
  });
}

export function useStudentHistory(id: string, page: number, pageSize: number) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.studentHistory(id, page),
    queryFn: ({ signal }) => studentsService.history(id, { page, pageSize }, signal),
    placeholderData: keepPreviousData,
  });
}

/**
 * One change to one student. The version on screen goes along, so two people
 * correcting the same record never overwrite each other without noticing.
 */
export function useStudentChange({ id, version }: Pick<StudentProfile, 'id' | 'version'>) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refresh = useRefreshAdmin();
  return useMutation({
    mutationFn: (send: (id: string, version: number) => Promise<StudentProfile>) =>
      send(id, version),
    onSuccess: (next) => {
      client.setQueryData(keys.admin.student(id), next);
      void refresh();
    },
  });
}
