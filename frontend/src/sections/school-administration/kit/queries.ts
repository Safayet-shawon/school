'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import {
  recordsService,
  type RecordInput,
  type RecordKey,
  type RecordQuery,
  type RecordRow,
} from '@/api/services/records';
import type { AcademicReference, AuditResource, ReferenceItem, StatusChange } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useQueryKeys } from '@/platform/workspace-context';

export function useRecords<K extends RecordKey>(key: K, query: RecordQuery, enabled = true) {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.records(key, query),
    queryFn: ({ signal }) => recordsService.list(key, query, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useReferenceQuery() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.reference,
    queryFn: ({ signal }) => recordsService.reference(signal),
  });
}

type ReferenceList = Exclude<
  keyof AcademicReference,
  'today' | 'activeYearId' | 'defaultSectionCapacity'
>;

/** Names and choices built from the reference list, in the reader's language. */
export function useLookup(reference: AcademicReference) {
  const localized = useLocalized();
  return useMemo(() => {
    const names = new Map<string, string>();
    for (const list of Object.values(reference)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) names.set(item.id, localized(item.name));
    }
    return {
      /** The name behind an ID. Empty when the record is outside this person's reach. */
      name: (id: string | null | undefined) => (id && names.get(id)) || '',
      /** What a form may offer: active records, and the one already chosen. */
      options: (
        list: ReferenceList,
        { keep, where }: { keep?: string | null; where?: (item: ReferenceItem) => boolean } = {},
      ) =>
        reference[list]
          .filter(
            (item) =>
              item.id === keep ||
              ((item.status === 'active' || (list === 'years' && isOpenYear(item))) &&
                (!where || where(item))),
          )
          .map((item) => ({ value: item.id, label: localized(item.name) })),
    };
  }, [reference, localized]);
}

export const isOpenYear = (item: Pick<ReferenceItem, 'status'>) =>
  item.status !== 'completed' && item.status !== 'archived';

export type Lookup = ReturnType<typeof useLookup>;

/**
 * After any change every list of the administration screens is fetched again when
 * it is next shown. The records depend on each other, so this is safer than guessing.
 */
export function useRefreshAdmin() {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useCallback(
    () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.admin.all }),
        client.invalidateQueries({ queryKey: keys.dashboard.all }),
      ]),
    [client, keys],
  );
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
