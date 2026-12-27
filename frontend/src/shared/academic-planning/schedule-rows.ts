import type { ScheduleDay, ScheduledLesson, SchedulePause } from '@/api/types';
import { minutesOf } from '@/shared/school-time';

export interface LessonRow {
  kind: 'lesson';
  key: string;
  period: ScheduledLesson['period'];
  shiftId: string;
  /** The usual time of this period in the week shown. A day may differ from it. */
  startsAt: string;
  endsAt: string;
  /** By date. More than one lesson when several sections are shown together. */
  cells: Map<string, ScheduledLesson[]>;
}

export interface PauseRow {
  kind: 'pause';
  key: string;
  pause: SchedulePause;
  startsAt: string;
  endsAt: string;
}

export type ScheduleRow = LessonRow | PauseRow;

/** The time that occurs most often. Of two equally common ones the earlier. */
function usual<T extends { startsAt: string; endsAt: string }>(items: readonly T[]) {
  const counts = new Map<string, { item: T; count: number }>();
  for (const item of items) {
    const key = `${item.startsAt}-${item.endsAt}`;
    const known = counts.get(key);
    if (known) known.count += 1;
    else counts.set(key, { item, count: 1 });
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.item.startsAt.localeCompare(b.item.startsAt),
  )[0]!.item;
}

/**
 * The rows of a week: one for each period of each shift, and one for each break.
 * Periods are matched by their number, because a short day has other times.
 */
export function scheduleRows(days: readonly ScheduleDay[]): ScheduleRow[] {
  const lessons = new Map<string, ScheduledLesson[]>();
  const pauses = new Map<string, SchedulePause[]>();
  const add = <T>(into: Map<string, T[]>, key: string, item: T) =>
    into.set(key, [...(into.get(key) ?? []), item]);
  for (const day of days) {
    for (const lesson of day.lessons) {
      add(lessons, `${lesson.shiftId} ${lesson.period.number ?? lesson.period.id}`, lesson);
    }
    const seen = new Map<string, number>();
    for (const pause of day.pauses) {
      const kind = `${pause.shiftId} ${pause.kind}`;
      const count = (seen.get(kind) ?? 0) + 1;
      seen.set(kind, count);
      add(pauses, `${kind} ${count}`, pause);
    }
  }
  const rows: ScheduleRow[] = [
    ...[...lessons].map(([key, items]): ScheduleRow => {
      const cells = new Map<string, ScheduledLesson[]>();
      for (const item of items) add(cells, item.date, item);
      const { startsAt, endsAt } = usual(items);
      const { period, shiftId } = items[0]!;
      return { kind: 'lesson', key, period, shiftId, startsAt, endsAt, cells };
    }),
    ...[...pauses].map(([key, items]): ScheduleRow => {
      const pause = usual(items);
      return { kind: 'pause', key, pause, startsAt: pause.startsAt, endsAt: pause.endsAt };
    }),
  ];
  return rows.sort(
    (a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt),
  );
}

export interface SectionWeek {
  section: ScheduledLesson['section'];
  shiftId: string;
  /** Lessons by date. */
  cells: Map<string, ScheduledLesson[]>;
}

/** The sections that occur in a schedule, in the order the API gives them. */
export function bySection(days: readonly ScheduleDay[]): SectionWeek[] {
  const sections = new Map<string, SectionWeek>();
  for (const lesson of days.flatMap((day) => day.lessons)) {
    let own = sections.get(lesson.section.id);
    if (!own) {
      own = { section: lesson.section, shiftId: lesson.shiftId, cells: new Map() };
      sections.set(lesson.section.id, own);
    }
    own.cells.set(lesson.date, [...(own.cells.get(lesson.date) ?? []), lesson]);
  }
  return [...sections.values()];
}

export interface FreeSpan {
  startsAt: string;
  endsAt: string;
}

/** The gaps between someone's lessons on one day. Short breaks between two bells do not count. */
export function freeSpans(
  lessons: readonly ScheduledLesson[],
  pauses: readonly SchedulePause[] = [],
  least = 20,
): FreeSpan[] {
  const busy = [...lessons, ...pauses].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const own = [...lessons].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (own.length === 0) return [];
  const last = own.reduce((end, lesson) => (lesson.endsAt > end ? lesson.endsAt : end), '');
  const spans: FreeSpan[] = [];
  let until = own[0]!.startsAt;
  for (const item of busy) {
    if (item.startsAt > last) break;
    if (item.startsAt > until && minutesOf(item.startsAt) - minutesOf(until) >= least) {
      spans.push({ startsAt: until, endsAt: item.startsAt });
    }
    if (item.endsAt > until) until = item.endsAt;
  }
  return spans;
}
