'use client';

import { useTranslations } from 'next-intl';
import type { FinanceOptions, LocalizedText } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import type { FilterValues, ListFilterDefinition } from '@/shared/records/list-tools';
import { monthsOfYear } from './query';
import { useMonthName } from './use-money';

export const useNamed = () => {
  const localized = useLocalized();
  return (rows: readonly { id: string; name: LocalizedText }[] = []) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
};

/** Year, month, campus, class and fee: the same five everywhere, in the same order. */
export function useScopeFilters(
  options: FinanceOptions | undefined,
  values: FilterValues,
  later = true,
): ListFilterDefinition[] {
  const t = useTranslations('Finance.common');
  const admin = useTranslations('Admin.common');
  const named = useNamed();
  const monthName = useMonthName();
  const year =
    options?.years.find((row) => row.id === values.yearId) ??
    options?.years.find((row) => row.status === 'active');
  return [
    {
      key: 'classId',
      label: t('class'),
      all: admin('allClasses'),
      options: named(options?.classes),
    },
    {
      key: 'month',
      label: t('month'),
      all: t('allMonths'),
      options: monthsOfYear(year).map((value) => ({ value, label: monthName(value) })),
    },
    {
      key: 'categoryId',
      label: t('category'),
      all: t('allCategories'),
      options: named(options?.categories),
      later,
    },
    {
      key: 'campusId',
      label: t('campus'),
      all: admin('allCampuses'),
      options: named(options?.campuses),
      later,
    },
    {
      key: 'yearId',
      label: admin('year'),
      all: admin('allYears'),
      options: named(options?.years),
      later,
    },
  ];
}
