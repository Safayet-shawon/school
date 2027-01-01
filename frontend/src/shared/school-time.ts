import type { Weekday } from '@/api/types';

/** Times are written as 08:15, so they sort and compare as they are. */
export interface TimeSpan {
  startsAt: string;
  endsAt: string;
}

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Two lessons clash when their real times meet, whatever their period numbers are. */
export const timesOverlap = (a: TimeSpan, b: TimeSpan) =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

export const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(':');
  return Number(hours) * 60 + Number(minutes);
};

export const lengthOf = ({ startsAt, endsAt }: TimeSpan) => minutesOf(endsAt) - minutesOf(startsAt);

const at = (day: string) => new Date(`${day}T00:00:00Z`);

export const weekdayOf = (day: string) => at(day).getUTCDay() as Weekday;

export function addDays(day: string, count: number) {
  const date = at(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Every date from the first to the last, both included. */
export function daysBetween(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to;) {
    days.push(day);
    const next = addDays(day, 1);
    // After the year 9999 a day is written differently and sorts before all others.
    if (next <= day) break;
    day = next;
  }
  return days;
}

/** The school's own week, beginning on the day it chose. */
export const weekdaysFrom = (first: number) =>
  Array.from({ length: 7 }, (_, index) => ((first + index) % 7) as Weekday);

/** The first day of the week a date lies in. */
export const weekStart = (day: string, first: number) =>
  addDays(day, -((weekdayOf(day) - first + 7) % 7));
