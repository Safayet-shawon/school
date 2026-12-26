'use client';

import { useMemo } from 'react';
import { useFormat } from '@/i18n/use-format';

/** Calendar days and clock times as the school writes them. Neither depends on a time zone. */
export function useDates() {
  const format = useFormat();
  return useMemo(() => {
    const day = (value: string) => new Date(`${value}T12:00:00Z`);
    const clock = (value: string) =>
      format.dateTime(new Date(`2026-01-01T${value}:00Z`), 'time', { timeZone: 'UTC' });
    return {
      date: (value: string) => format.dateTime(day(value), 'date', { timeZone: 'UTC' }),
      range: (from: string, to: string) =>
        from === to
          ? format.dateTime(day(from), 'date', { timeZone: 'UTC' })
          : `${format.dateTime(day(from), 'date', { timeZone: 'UTC' })} – ${format.dateTime(day(to), 'date', { timeZone: 'UTC' })}`,
      clock,
      hours: (from: string, to: string) => `${clock(from)} – ${clock(to)}`,
    };
  }, [format]);
}
