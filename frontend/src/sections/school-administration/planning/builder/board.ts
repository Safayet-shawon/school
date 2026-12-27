import type {
  PeriodTemplate,
  TemplateDay,
  TemplatePeriod,
  TimetableEntry,
  Weekday,
} from '@/api/types';
import { weekdaysFrom } from '@/shared/school-time';

/** What is being edited: the lessons and the period plan they stand in. */
export interface Board {
  templateId: string;
  entries: readonly TimetableEntry[];
}

export interface History {
  past: readonly Board[];
  present: Board;
  future: readonly Board[];
}

export type BoardAction =
  | { type: 'change'; board: Board }
  | { type: 'undo' }
  | { type: 'redo' }
  /** The API has answered with the saved version. Earlier steps can still be undone. */
  | { type: 'saved'; board: Board }
  | { type: 'reset'; board: Board };

const mostSteps = 100;

export const startOf = (board: Board): History => ({ past: [], present: board, future: [] });

export const sameBoard = (a: Board, b: Board) =>
  a.templateId === b.templateId && facts(a.entries) === facts(b.entries);

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextOrNull = (value: unknown) => value === null || isText(value);

/** Whether something read back from the browser is still a board. */
export function isBoard(value: unknown): value is Board {
  const { templateId, entries } = (value ?? {}) as Partial<Board>;
  return (
    isText(templateId) &&
    Array.isArray(entries) &&
    (entries as (Partial<TimetableEntry> | null)[]).every(
      (entry) =>
        isText(entry?.id) &&
        [0, 1, 2, 3, 4, 5, 6].includes(entry.weekday as number) &&
        isText(entry.periodId) &&
        isText(entry.subjectId) &&
        isTextOrNull(entry.teacherId) &&
        isTextOrNull(entry.roomId),
    )
  );
}

/** The lessons without their IDs and order, because neither says anything about the week. */
const facts = (entries: readonly TimetableEntry[]) =>
  entries
    .map((entry) =>
      [entry.weekday, entry.periodId, entry.subjectId, entry.teacherId, entry.roomId].join(' '),
    )
    .sort()
    .join('\n');

export function boardReducer(history: History, action: BoardAction): History {
  const { past, present, future } = history;
  switch (action.type) {
    case 'change':
      return sameBoard(present, action.board)
        ? history
        : { past: [...past, present].slice(-mostSteps), present: action.board, future: [] };
    case 'undo': {
      const before = past.at(-1);
      return before
        ? { past: past.slice(0, -1), present: before, future: [present, ...future] }
        : history;
    }
    case 'redo': {
      const [next, ...rest] = future;
      return next ? { past: [...past, present], present: next, future: rest } : history;
    }
    case 'saved':
      return { ...history, present: action.board };
    case 'reset':
      return startOf(action.board);
  }
}

export interface Slot {
  weekday: Weekday;
  periodId: string;
}

export const slotKey = ({ weekday, periodId }: Slot) => `${weekday} ${periodId}`;
export const isAt = (entry: TimetableEntry, slot: Slot) =>
  entry.weekday === slot.weekday && entry.periodId === slot.periodId;

export type NewLesson = Pick<TimetableEntry, 'subjectId' | 'teacherId' | 'roomId'>;

const newId = () => `new-${crypto.randomUUID()}`;

/** Puts a lesson into a place. Whatever stood there makes way for it. */
export const placeLesson = (
  entries: readonly TimetableEntry[],
  // Only the place is taken over. A lesson that is passed as a place keeps its own ID.
  { weekday, periodId }: Slot,
  lesson: NewLesson,
): TimetableEntry[] => [
  ...entries.filter((entry) => !isAt(entry, { weekday, periodId })),
  { id: newId(), weekday, periodId, ...lesson },
];

/** Moves a lesson. If the place is taken, the two lessons change places. */
export function moveLesson(
  entries: readonly TimetableEntry[],
  id: string,
  to: Slot,
): TimetableEntry[] {
  const moved = entries.find((entry) => entry.id === id);
  if (!moved || isAt(moved, to)) return [...entries];
  const { weekday, periodId } = moved;
  return entries.map((entry) => {
    if (entry.id === id) return { ...entry, weekday: to.weekday, periodId: to.periodId };
    return isAt(entry, to) ? { ...entry, weekday, periodId } : entry;
  });
}

export const removeLesson = (entries: readonly TimetableEntry[], id: string) =>
  entries.filter((entry) => entry.id !== id);

export interface BoardRow {
  key: string;
  kind: 'lesson' | 'pause';
  /** By weekday. A short day may have fewer periods, or the same ones at other times. */
  periods: Partial<Record<Weekday, TemplatePeriod>>;
  /** The time most days keep. */
  usual: TemplatePeriod;
}

const isPause = (period: TemplatePeriod) => period.kind !== 'lesson';

/** The rows of the week: the same period number on every day, breaks in between. */
export function boardRows(days: readonly TemplateDay[]): BoardRow[] {
  const rows = new Map<string, BoardRow & { size: number }>();
  for (const day of days) {
    const seen = new Map<string, number>();
    for (const period of day.periods) {
      const count = (seen.get(period.kind) ?? 0) + 1;
      seen.set(period.kind, count);
      const key = isPause(period) ? `${period.kind} ${count}` : `lesson ${period.number}`;
      const row = rows.get(key) ?? {
        key,
        kind: isPause(period) ? 'pause' : 'lesson',
        periods: {},
        usual: period,
        size: 0,
      };
      if (day.weekdays.length > row.size) {
        row.usual = period;
        row.size = day.weekdays.length;
      }
      for (const weekday of day.weekdays) row.periods[weekday] = period;
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .map(({ size: _, ...row }) => row)
    .sort((a, b) => a.usual.startsAt.localeCompare(b.usual.startsAt));
}

/** The days the plan names, in the order of the school's own week. */
export const boardDays = (template: Pick<PeriodTemplate, 'days'>, weekStartsOn: number) => {
  const named = new Set(template.days.flatMap((day) => day.weekdays));
  return weekdaysFrom(weekStartsOn).filter((weekday) => named.has(weekday));
};

export const periodAt = (template: Pick<PeriodTemplate, 'days'>, slot: Slot) =>
  template.days
    .find((day) => day.weekdays.includes(slot.weekday))
    ?.periods.find((period) => period.id === slot.periodId);
