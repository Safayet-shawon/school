import { describe, expect, it } from 'vitest';
import type { TemplateDay, TimetableEntry } from '@/api/types';
import {
  boardDays,
  boardReducer,
  boardRows,
  moveLesson,
  periodAt,
  placeLesson,
  removeLesson,
  sameBoard,
  startOf,
  type Board,
} from '@/sections/school-administration/planning/builder/board';
import {
  nextPeriod,
  templateSchema,
  usualName,
} from '@/sections/school-administration/planning/periods/template-rules';
import { datesOf, shiftMonth } from '@/shared/academic-planning/dates';

const entry = (id: string, weekday: 0 | 1, periodId: string, subjectId = 'maths') =>
  ({ id, weekday, periodId, subjectId, teacherId: 't', roomId: null }) satisfies TimetableEntry;
const board = (...entries: TimetableEntry[]): Board => ({ templateId: 'morning', entries });

const lesson = (number: number, startsAt: string, endsAt: string) => ({
  id: `p${number}`,
  kind: 'lesson' as const,
  number,
  name: usualName('lesson', number),
  startsAt,
  endsAt,
});
const pause = {
  id: 'break',
  kind: 'break' as const,
  number: null,
  name: usualName('break', null),
  startsAt: '08:40',
  endsAt: '09:00',
};
const days: TemplateDay[] = [
  { weekdays: [0, 1], periods: [lesson(1, '08:00', '08:40'), pause, lesson(2, '09:00', '09:40')] },
  { weekdays: [4], periods: [lesson(1, '08:00', '08:30')] },
];

describe('the lessons on the board', () => {
  const first = entry('a', 0, 'p1');
  const second = entry('b', 1, 'p2', 'english');

  it('replaces what stands in a place', () => {
    const next = placeLesson([first, second], first, {
      subjectId: 'physics',
      teacherId: 'g',
      roomId: null,
    });
    expect(next).toHaveLength(2);
    expect(next.find((item) => item.weekday === 0)?.subjectId).toBe('physics');
  });

  it('moves a lesson to a free place, and swaps it with one that is there', () => {
    expect(moveLesson([first, second], 'a', { weekday: 1, periodId: 'p1' })[0]).toMatchObject({
      weekday: 1,
      periodId: 'p1',
    });
    const [a, b] = moveLesson([first, second], 'a', second);
    expect(a).toMatchObject({ id: 'a', weekday: 1, periodId: 'p2' });
    expect(b).toMatchObject({ id: 'b', weekday: 0, periodId: 'p1' });
  });

  it('leaves everything alone when a lesson is dropped where it was, or is gone', () => {
    expect(moveLesson([first], 'a', first)).toEqual([first]);
    expect(moveLesson([first], 'x', second)).toEqual([first]);
    expect(removeLesson([first, second], 'a')).toEqual([second]);
  });

  it('sees no change when only the order or the IDs differ', () => {
    expect(sameBoard(board(first, second), board(second, { ...first, id: 'z' }))).toBe(true);
    expect(sameBoard(board(first), { ...board(first), templateId: 'day' })).toBe(false);
  });
});

describe('undo and redo', () => {
  const start = board();
  const one = board(entry('a', 0, 'p1'));
  const two = board(entry('a', 0, 'p1'), entry('b', 1, 'p1'));

  it('steps back and forth, and forgets the way forward after a new change', () => {
    let history = startOf(start);
    history = boardReducer(history, { type: 'change', board: one });
    history = boardReducer(history, { type: 'change', board: two });
    history = boardReducer(history, { type: 'undo' });
    expect(history.present).toBe(one);
    expect(boardReducer(history, { type: 'redo' }).present).toBe(two);
    history = boardReducer(history, { type: 'undo' });
    expect(boardReducer(history, { type: 'undo' })).toBe(history);
    history = boardReducer(history, { type: 'change', board: two });
    expect(history.future).toEqual([]);
  });

  it('does not count a change that changes nothing, and stays possible after saving', () => {
    const history = boardReducer(startOf(start), { type: 'change', board: one });
    expect(boardReducer(history, { type: 'change', board: one })).toBe(history);
    const saved = boardReducer(history, { type: 'saved', board: { ...one } });
    expect(boardReducer(saved, { type: 'undo' }).present).toBe(start);
  });
});

describe('the rows and days of the week', () => {
  it('lines up the same period of days with different times', () => {
    const rows = boardRows(days);
    expect(rows.map((row) => row.key)).toEqual(['lesson 1', 'break 1', 'lesson 2']);
    expect(rows[0]!.usual.endsAt).toBe('08:40');
    expect(rows[0]!.periods[4]?.endsAt).toBe('08:30');
    expect(rows[2]!.periods[4]).toBeUndefined();
  });

  it('follows the first day of the school’s own week', () => {
    expect(boardDays({ days }, 0)).toEqual([0, 1, 4]);
    expect(boardDays({ days }, 1)).toEqual([1, 4, 0]);
    expect(periodAt({ days }, { weekday: 4, periodId: 'p2' })).toBeUndefined();
  });

  it('fills a month up to whole weeks', () => {
    expect(datesOf('month', '2026-11-17', 0)).toEqual({ from: '2026-11-01', to: '2026-12-05' });
    expect(datesOf('week', '2026-11-17', 6)).toEqual({ from: '2026-11-14', to: '2026-11-20' });
    expect(shiftMonth('2026-01-31', -1)).toBe('2025-12-01');
  });
});

describe('the form of a period plan', () => {
  const values = {
    name: { en: 'Morning', bn: 'প্রভাতি' },
    yearId: 'y',
    shiftId: 's',
    campusId: null,
    days,
  };
  const problems = (change: object) => {
    const result = templateSchema.safeParse({ ...values, ...change });
    return result.success
      ? {}
      : Object.fromEntries(result.error.issues.map((item) => [item.path.join('.'), item.message]));
  };

  it('accepts a good plan', () => expect(problems({})).toEqual({}));

  it('names the line with overlapping, backward or repeated periods', () => {
    const day = (...periods: object[]) => ({ days: [{ weekdays: [0], periods }] });
    expect(problems(day(lesson(1, '08:00', '08:40'), lesson(2, '08:30', '09:00')))).toEqual({
      'days.0.periods.1.startsAt': 'overlap',
    });
    expect(problems(day(lesson(1, '09:00', '08:40')))).toEqual({
      'days.0.periods.0.endsAt': 'time_range',
    });
    expect(problems(day(lesson(1, '08:00', '08:40'), lesson(1, '08:40', '09:00')))).toEqual({
      'days.0.periods.1.number': 'duplicate',
    });
    expect(problems(day(pause))).toEqual({ 'days.0.periods': 'no_lessons' });
  });

  it('refuses a weekday in two groups', () => {
    expect(problems({ days: [days[0], { ...days[1], weekdays: [1] }] })).toEqual({
      'days.1.weekdays': 'day_taken',
    });
  });

  it('continues where the last period ended, with the same length', () => {
    expect(nextPeriod(days[0]!.periods, 'lesson')).toMatchObject({
      id: 'p3',
      number: 3,
      startsAt: '09:40',
      endsAt: '10:20',
      name: { en: 'Period 3', bn: '৩ নং পিরিয়ড' },
    });
    // A second break needs an ID of its own.
    expect(nextPeriod(days[0]!.periods, 'break').id).not.toBe('break');
  });
});
