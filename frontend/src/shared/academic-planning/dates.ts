import { addDays, weekStart } from '@/shared/school-time';

export type ScheduleSpan = 'day' | 'week' | 'month';

export const shiftMonth = (day: string, by: number) => {
  const first = new Date(`${day.slice(0, 7)}-01T12:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() + by);
  return first.toISOString().slice(0, 10);
};

/** The dates a view needs. A month is filled up to whole weeks. */
export function datesOf(span: ScheduleSpan, day: string, weekStartsOn: number) {
  if (span === 'day') return { from: day, to: day };
  if (span === 'week') {
    const from = weekStart(day, weekStartsOn);
    return { from, to: addDays(from, 6) };
  }
  const from = weekStart(`${day.slice(0, 7)}-01`, weekStartsOn);
  const last = addDays(shiftMonth(day, 1), -1);
  return { from, to: addDays(weekStart(last, weekStartsOn), 6) };
}
