import type { LeadershipPeriod } from '@/api/types';
import { periodOf } from '@/shared/attendance/period';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays, daysBetween } from '@/shared/school-time';
import { today } from '../../clock';
import type { Dataset } from '../types';

export const periods: readonly LeadershipPeriod[] = ['day', 'week', 'month', 'custom'];
/** A longer time would have to be counted from thousands of registers in one request. */
export const mostDays = 186;

export interface Span {
  from: string;
  to: string;
}
export interface Wanted {
  period: LeadershipPeriod;
  from: string | null;
  to: string | null;
}

/**
 * The days a report is about, and the same number of days right before them. `from` names a day of
 * the period, and with a custom period its first day. A day that has not come yet never counts.
 */
export function spanOf(
  data: Dataset,
  { period, from, to }: Wanted,
): Span | { wrong: 'from' | 'to' } {
  if (from !== null && !isCalendarDay(from)) return { wrong: 'from' };
  if (to !== null && !isCalendarDay(to)) return { wrong: 'to' };
  const on = from ?? today();
  if (on > today()) return { wrong: 'from' };
  if (period === 'custom') {
    if (!from) return { wrong: 'from' };
    if (!to || to < from) return { wrong: 'to' };
    const last = to > today() ? today() : to;
    return daysBetween(from, last).length > mostDays ? { wrong: 'to' } : { from, to: last };
  }
  if (period === 'day') return { from: on, to: on };
  const span = periodOf(period, on, data.settings.preferences.weekStartsOn);
  return { from: span.from, to: span.to > today() ? today() : span.to };
}

export const daysIn = ({ from, to }: Span) => daysBetween(from, to);

export function before(span: Span): Span {
  const to = addDays(span.from, -1);
  return { from: addDays(to, 1 - daysIn(span).length), to };
}

/** The steps of a chart: days for a month, weeks for a longer time. */
export function stepsOf(span: Span): Span[] {
  const days = daysIn(span);
  const size = days.length > 31 ? 7 : 1;
  const steps: Span[] = [];
  for (let index = 0; index < days.length; index += size) {
    steps.push({ from: days[index]!, to: days[Math.min(index + size, days.length) - 1]! });
  }
  return steps;
}

export const inside = (at: string | null | undefined, { from, to }: Span) =>
  Boolean(at && at.slice(0, 10) >= from && at.slice(0, 10) <= to);
