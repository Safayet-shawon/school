import { describe, expect, it } from 'vitest';
import type { AttendanceValue } from '@/api/types';
import {
  countMarks,
  entriesFrom,
  isMarks,
  markProblems,
  sameMarks,
  withStatus,
  type Marks,
} from '@/shared/attendance/marks';
import { periodOf } from '@/shared/attendance/period';
import { csvOf } from '@/shared/records/csv';

const value = (next: Partial<AttendanceValue> = {}): AttendanceValue => ({
  status: 'present',
  minutesLate: null,
  leftAt: null,
  note: '',
  ...next,
});
const lesson = {
  startsAt: '11:25',
  policy: { lateAfterMinutes: 10, absentAfterMinutes: 40 },
} as Parameters<typeof markProblems>[1];

describe('marks before they are sent', () => {
  it('keeps with a new status only what fits it', () => {
    const late = value({ status: 'late', minutesLate: 12, leftAt: '11:50', note: 'Bus' });
    expect(withStatus(late, 'present')).toEqual(value({ leftAt: '11:50', note: 'Bus' }));
    expect(withStatus(late, 'absent')).toEqual(value({ status: 'absent', note: 'Bus' }));
  });

  it('names everybody, also those nobody has marked', () => {
    const entries = ['b', 'a'].map((id) => ({ student: { id }, ...value() }));
    const marks: Marks = { a: value(), b: value({ status: 'unmarked' }) };
    const sent = entriesFrom({ entries } as unknown as Parameters<typeof entriesFrom>[0], marks);
    expect(sent.map(({ studentId, status }) => [studentId, status])).toEqual([
      ['b', 'unmarked'],
      ['a', 'present'],
    ]);
    expect(countMarks(marks)).toMatchObject({ unmarked: 1, present: 1, absent: 0 });
  });

  it('tells a change from a space at the end of a note', () => {
    expect(sameMarks({ a: value({ note: 'x' }) }, { a: value({ note: 'x ' }) })).toBe(true);
    expect(sameMarks({ a: value() }, { a: value({ status: 'absent' }) })).toBe(false);
    expect(sameMarks({ a: value() }, { b: value() })).toBe(false);
  });

  it('finds the mistakes the API would find', () => {
    const late = (minutesLate: number) =>
      markProblems(value({ status: 'late', minutesLate }), lesson).minutesLate;
    expect([1.5, 0, 9, 10, 39, 40].map(late)).toEqual([
      'number',
      'number',
      'still_on_time',
      undefined,
      undefined,
      'counts_as_absent',
    ]);
    expect(markProblems(value({ leftAt: '11:25' }), lesson)).toEqual({ leftAt: 'outside_day' });
    expect(markProblems(value({ leftAt: '11:40' }), lesson)).toEqual({});
  });

  it('believes nothing from the storage of the browser that is not a set of marks', () => {
    expect(isMarks({ a: value() })).toBe(true);
    for (const wrong of [null, [], 'x', { a: null }, { a: { ...value(), status: 'here' } }]) {
      expect(isMarks(wrong)).toBe(false);
    }
  });
});

describe('the time a report covers', () => {
  it('is exactly the month or the week', () => {
    expect(periodOf('month', '2026-01-31', 0)).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(periodOf('month', '2028-02-10', 0)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodOf('month', '2026-12-05', 0)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodOf('week', '2026-11-17', 0)).toMatchObject({ from: '2026-11-15' });
  });

  it('is written to a file that cannot run formulas', () => {
    expect(csvOf([['=1+1', 'a"b', 3]])).toContain(`"'=1+1","a""b","3"`);
  });
});
