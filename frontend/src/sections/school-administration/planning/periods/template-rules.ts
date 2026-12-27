import * as z from 'zod/mini';
import type { PeriodKind, TemplatePeriod, Weekday } from '@/api/types';
import { limits } from '@/shared/academic-planning/limits';
import { bothLanguages, choice, maybe, time } from '@/shared/forms/schemas';
import { lengthOf, minutesOf, timesOverlap } from '@/shared/school-time';

export const periodKinds = ['lesson', 'assembly', 'break', 'other'] as const;

const period = z.object({
  id: z.string(),
  kind: z.enum(periodKinds),
  number: z.nullable(z.number()),
  name: bothLanguages(),
  startsAt: time(),
  endsAt: time(),
});

const day = z
  .object({
    weekdays: z.array(z.custom<Weekday>()).check(z.minLength(1, 'required')),
    periods: z.array(period).check(z.maxLength(limits.periods, 'too_many_periods')),
  })
  .check((context) => {
    const { periods } = context.value;
    const mark = (path: (string | number)[], message: string) =>
      context.issues.push({ code: 'custom', message, path, input: context.value });
    if (!periods.some((item) => item.kind === 'lesson')) mark(['periods'], 'no_lessons');
    periods.forEach((item, index) => {
      if (item.startsAt && item.endsAt && item.endsAt <= item.startsAt) {
        mark(['periods', index, 'endsAt'], 'time_range');
      } else if (periods.slice(0, index).some((other) => timesOverlap(other, item))) {
        mark(['periods', index, 'startsAt'], 'overlap');
      }
      if (item.kind !== 'lesson') return;
      const { number } = item;
      if (number === null || !Number.isInteger(number) || number < 1 || number > 20) {
        mark(['periods', index, 'number'], 'number');
      } else if (periods.slice(0, index).some((other) => other.number === number)) {
        mark(['periods', index, 'number'], 'duplicate');
      }
    });
  });

/** The same rules the API keeps. It has the last word, and it alone knows the shift. */
export const templateSchema = z
  .object({
    name: bothLanguages(),
    yearId: choice(),
    shiftId: choice(),
    campusId: maybe(),
    days: z
      .array(day)
      .check(z.minLength(1, 'required'), z.maxLength(limits.dayGroups, 'too_many_day_groups')),
  })
  .check((context) => {
    const taken = new Set<Weekday>();
    context.value.days.forEach(({ weekdays }, index) => {
      if (weekdays.some((weekday) => taken.has(weekday))) {
        context.issues.push({
          code: 'custom',
          message: 'day_taken',
          path: ['days', index, 'weekdays'],
          input: context.value,
        });
      }
      for (const weekday of weekdays) taken.add(weekday);
    });
  });
export type TemplateValues = z.infer<typeof templateSchema>;

const bangla = (value: number) =>
  String(value).replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);

/** The usual name of a period, in both languages. The school may change it. */
export function usualName(kind: PeriodKind, number: number | null) {
  switch (kind) {
    case 'lesson':
      return { en: `Period ${number ?? ''}`.trim(), bn: `${bangla(number ?? 0)} নং পিরিয়ড` };
    case 'assembly':
      return { en: 'Assembly', bn: 'সমাবেশ' };
    case 'break':
      return { en: 'Tiffin break', bn: 'টিফিন বিরতি' };
    case 'other':
      return { en: '', bn: '' };
  }
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** The next line: right after the last one, and as long as the last one of its kind. */
export function nextPeriod(
  periods: readonly TemplatePeriod[],
  kind: 'lesson' | 'break',
): TemplatePeriod {
  const last = periods.at(-1);
  const alike = periods.findLast((item) => item.kind === kind);
  const usual = kind === 'lesson' ? 40 : 30;
  const known = alike && alike.endsAt > alike.startsAt ? lengthOf(alike) : usual;
  const number =
    kind === 'lesson' ? Math.max(0, ...periods.map((item) => item.number ?? 0)) + 1 : null;
  const start = last?.endsAt ? minutesOf(last.endsAt) : null;
  const end = start === null ? null : start + known;
  // The same period keeps its ID on every day, so a lesson finds its place again.
  const wanted = kind === 'lesson' ? `p${number}` : 'break';
  return {
    id: periods.some((item) => item.id === wanted) ? `p-${crypto.randomUUID()}` : wanted,
    kind,
    number,
    name: usualName(kind, number),
    startsAt: start === null ? '' : clock(start),
    endsAt: end === null || end >= 24 * 60 ? '' : clock(end),
  };
}
