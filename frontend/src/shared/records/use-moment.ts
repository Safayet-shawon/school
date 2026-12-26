'use client';

import { useFormat } from '@/i18n/use-format';

/** The day and the time something happened, for histories. */
export function useMoment() {
  const format = useFormat();
  return (value: string) => {
    const moment = new Date(value);
    return `${format.dateTime(moment, 'date')}, ${format.dateTime(moment, 'time')}`;
  };
}
