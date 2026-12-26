'use client';

import { useTranslations } from 'next-intl';
import type { AcademicReference } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import type { FilterValues, ListFilterDefinition } from './list-tools';
import { isOpenYear } from './reference';

/** Every list that belongs to a year opens on the active one, and finished years stay readable. */
export function useYearFilter(reference: AcademicReference) {
  const t = useTranslations('Admin.common');
  const localized = useLocalized();
  const filter: ListFilterDefinition = {
    key: 'yearId',
    label: t('year'),
    options: reference.years.map((year) => ({ value: year.id, label: localized(year.name) })),
  };
  return {
    filter,
    initial: { yearId: reference.activeYearId ?? reference.years[0]?.id } satisfies FilterValues,
    isOpen: ({ yearId }: FilterValues) =>
      reference.years.some((year) => year.id === yearId && isOpenYear(year)),
  };
}
