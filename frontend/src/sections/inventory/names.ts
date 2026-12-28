'use client';

import { useTranslations } from 'next-intl';

export const departments = [
  'administration',
  'academic',
  'science',
  'ict',
  'sports',
  'examinations',
  'accounts',
  'shop',
] as const;
export const itemKinds = ['supply', 'resale', 'asset'] as const;
export const movementKinds = [
  'opening',
  'receipt',
  'valuation',
  'issue',
  'moved_out',
  'moved_in',
  'adjustment',
  'sale',
  'sale_return',
  'purchase_return',
] as const;

/** The choices of a filter or a form, in the words of the reader. */
export function useChoices() {
  const t = useTranslations('Inventory');
  return {
    departments: departments.map((value) => ({ value, label: t(`department.${value}`) })),
    itemKinds: itemKinds.map((value) => ({
      value,
      label: t(`itemKind.${value}`),
      detail: t(`itemKindHint.${value}`),
    })),
    movementKinds: movementKinds.map((value) => ({ value, label: t(`movement.${value}`) })),
    status: <T extends string>(values: readonly T[]) =>
      values.map((value) => ({ value, label: t(`status.${value as 'draft'}`) })),
  };
}
