'use client';

import { useFormat } from '@/i18n/use-format';

/** The days of the week in the reader's language, Sunday first. 4 January 2026 was a Sunday. */
export function useWeekdays(style: 'long' | 'short' = 'long') {
  const format = useFormat();
  return Array.from({ length: 7 }, (_, day) =>
    format.dateTime(new Date(Date.UTC(2026, 0, 4 + day, 12)), { weekday: style, timeZone: 'UTC' }),
  );
}
