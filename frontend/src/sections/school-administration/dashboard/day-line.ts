import type { Period } from '@/api/types';

const ms = (value: string) => new Date(value).getTime();

export interface DayPosition {
  /** Where the sun stands between the first bell and the last, from 0 to 1. */
  progress: number;
  current: Period | null;
  minutesLeft: number;
  state: 'before' | 'during' | 'after';
}

export function dayPosition(periods: readonly Period[], now: string): DayPosition {
  const first = periods[0];
  const last = periods.at(-1);
  if (!first || !last) return { progress: 0, current: null, minutesLeft: 0, state: 'before' };

  const at = ms(now);
  const start = ms(first.startsAt);
  const end = ms(last.endsAt);
  if (at < start) return { progress: 0, current: null, minutesLeft: 0, state: 'before' };
  if (at >= end) return { progress: 1, current: null, minutesLeft: 0, state: 'after' };

  const current = periods.find((period) => at >= ms(period.startsAt) && at < ms(period.endsAt));
  return {
    progress: (at - start) / (end - start),
    current: current ?? null,
    minutesLeft: current ? Math.ceil((ms(current.endsAt) - at) / 60_000) : 0,
    state: 'during',
  };
}

export const minutesIn = (period: Period) => (ms(period.endsAt) - ms(period.startsAt)) / 60_000;
