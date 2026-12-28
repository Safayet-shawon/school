import { datesOf, shiftMonth } from '@/shared/academic-planning/dates';
import { addDays } from '@/shared/school-time';

export type Span = 'week' | 'month';

/** The exact days of a week or a month. A calendar view fills a month up to whole weeks. */
export function periodOf(span: Span, day: string, weekStartsOn: number) {
  if (span === 'week') return datesOf('week', day, weekStartsOn);
  return { from: `${day.slice(0, 7)}-01`, to: addDays(shiftMonth(day, 1), -1) };
}
