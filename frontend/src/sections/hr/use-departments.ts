'use client';

import { useTranslations } from 'next-intl';
import type { LocalizedText } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import type { ListFilterDefinition } from '@/shared/records/list-tools';

/** The departments people really belong to. The API knows them by their English name. */
export function useDepartments(names: readonly LocalizedText[] = []): ListFilterDefinition {
  const t = useTranslations('Hr.employees');
  const localized = useLocalized();
  return {
    key: 'department',
    label: t('department'),
    all: t('allDepartments'),
    options: names.map((name) => ({ value: name.en, label: localized(name) })),
  };
}
