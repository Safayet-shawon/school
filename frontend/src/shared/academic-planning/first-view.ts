import { isCalendarDay } from '@/shared/calendar-day';
import { datesOf, type ScheduleSpan } from './dates';

/** The filters the routine page keeps in its address. The server prepares the same view. */
export const routineKeys = [
  'campusId',
  'shiftId',
  'classId',
  'sectionId',
  'teacherId',
  'roomId',
] as const;

type Values = Record<string, string | undefined>;

/** One section, teacher or room has a week worth reading. Many of them are read day by day. */
export const isNarrow = (values: Values) =>
  Boolean(values.sectionId ?? values.teacherId ?? values.roomId);

export function routineView(values: Values, today: string, weekStartsOn: number) {
  const day = isCalendarDay(values.date) ? values.date : today;
  const asked = values.view;
  const span: ScheduleSpan =
    asked === 'day' || asked === 'week' || asked === 'month'
      ? asked
      : isNarrow(values)
        ? 'week'
        : 'day';
  const filters = Object.fromEntries(
    routineKeys.flatMap((key) => (values[key] ? [[key, values[key]]] : [])),
  );
  return { day, span, query: { ...datesOf(span, day, weekStartsOn), ...filters } };
}
