import { isCalendarDay } from '@/shared/calendar-day';
import { fieldsProblem, queryOf } from './http';
import type { Fields } from './rules/academics';

/** Refuses a filter with a value nobody offered. It is never read as "everything". */
export function filtersOf(
  request: Request,
  choices: Record<string, readonly string[]>,
  days: string[],
) {
  const params = queryOf(request);
  const fields: Fields = {};
  for (const [key, values] of Object.entries(choices)) {
    const value = params.get(key);
    if (value !== null && !values.includes(value)) fields[key] = 'malformed';
  }
  for (const key of days) {
    const value = params.get(key);
    if (value !== null && !isCalendarDay(value)) fields[key] = 'malformed';
  }
  for (const key of ['page', 'pageSize']) {
    const value = params.get(key);
    if (value !== null && !/^[1-9]\d{0,5}$/.test(value)) fields[key] = 'number';
  }
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}
