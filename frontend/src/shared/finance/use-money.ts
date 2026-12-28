'use client';

import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import type { Language } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { formatMinor } from '@/platform/finance/money';

/** Amounts as people here write them. The value itself stays a whole number of poisha. */
export function useMoney() {
  const language = useLocale() as Language;
  return useMemo(
    () => (minor: number, how?: { exact?: boolean }) => formatMinor(minor, language, how),
    [language],
  );
}

/** "September 2026" for "2026-09". */
export function useMonthName() {
  const format = useFormat();
  return (month: string, short = false) =>
    format.dateTime(new Date(`${month}-15T12:00:00Z`), {
      month: short ? 'short' : 'long',
      ...(short ? {} : { year: 'numeric' }),
      timeZone: 'UTC',
    });
}
