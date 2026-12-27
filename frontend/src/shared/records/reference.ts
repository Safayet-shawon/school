'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { recordsService } from '@/api/services/records';
import type { AcademicReference, ReferenceItem } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useQueryKeys } from '@/platform/workspace-context';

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
