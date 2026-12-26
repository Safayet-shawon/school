'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { DocumentKind, DocumentType, Gender, Relationship } from '@/api/types';
import { useFormat } from '@/i18n/use-format';

export const genders: readonly Gender[] = ['female', 'male', 'other'];
export const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const relationships: readonly Relationship[] = [
  'father',
  'mother',
  'grandparent',
  'sibling',
  'relative',
  'legal_guardian',
  'other',
];

/** Codes from student records, in words. */
export function useRecordWords() {
  const t = useTranslations('Records');
  const format = useFormat();
  return useMemo(
    () => ({
      gender: (value: Gender) => t(`gender_${value}`),
      relationship: (value: Relationship) => t(`rel_${value}`),
      document: (kind: DocumentKind) => t(`doc_${kind}`),
      file: (type: DocumentType, size: number) => {
        const large = size >= 1024 * 1024;
        const amount = format.number(size / (large ? 1024 * 1024 : 1024), {
          maximumFractionDigits: large ? 1 : 0,
          minimumFractionDigits: 0,
        });
        return `${t(type === 'application/pdf' ? 'file_pdf' : 'file_image')}, ${t(large ? 'megabytes' : 'kilobytes', { size: amount })}`;
      },
      genders: genders.map((value) => ({ value, label: t(`gender_${value}`) })),
      bloodGroups: bloodGroups.map((value) => ({ value, label: value })),
      relationships: relationships.map((value) => ({ value, label: t(`rel_${value}`) })),
    }),
    [t, format],
  );
}
