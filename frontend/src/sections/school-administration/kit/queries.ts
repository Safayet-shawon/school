'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import {
  recordsService,
  type RecordInput,
  type RecordKey,
  type RecordQuery,
  type RecordRow,
} from '@/api/services/records';
import type { AuditResource, StatusChange } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';
import { useRefreshAdmin } from '@/shared/records/reference';

export * from '@/shared/records/reference';

export function useRecords<K extends RecordKey>(key: K, query: RecordQuery, enabled = true) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.records(key, query),
    queryFn: ({ signal }) => recordsService.list(key, query, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveRecord<K extends RecordKey>(key: K) {
  const onSuccess = useRefreshAdmin();
  return useMutation({
    mutationFn: ({ record, input }: { record: RecordRow<K> | null; input: RecordInput<K> }) =>
      record
        ? recordsService.update(key, record.id, input, record.version)
        : recordsService.create(key, input),
    onSuccess,
  });
}

export function useRecordStatus<K extends RecordKey>(key: K) {
  const onSuccess = useRefreshAdmin();
  return useMutation({
    mutationFn: ({ id, ...change }: StatusChange & { id: string }) =>
      recordsService.setStatus(key, id, change),
    onSuccess,
  });
}

export function useRemoveRecord(key: RecordKey) {
  const onSuccess = useRefreshAdmin();
  return useMutation({ mutationFn: (id: string) => recordsService.remove(key, id), onSuccess });
}

export function useDependencies(resource: AuditResource, id: string, enabled: boolean) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.dependencies(resource, id),
    queryFn: ({ signal }) => recordsService.dependencies(resource, id, signal),
    enabled,
  });
}
