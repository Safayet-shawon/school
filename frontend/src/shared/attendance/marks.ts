import type {
  AttendanceEntryInput,
  AttendanceRegister,
  AttendanceStatus,
  AttendanceValue,
} from '@/api/types';
import { limits } from '@/shared/academic-planning/limits';
import { isTime } from '@/shared/school-time';

/** What was said about each student, by student. */
export type Marks = Record<string, AttendanceValue>;

type Taken = Pick<AttendanceRegister, 'entries'>;

const statuses: readonly unknown[] = [
  'unmarked',
  'present',
  'absent',
  'late',
  'excused',
] satisfies AttendanceStatus[];

export const marksOf = ({ entries }: Taken): Marks =>
  Object.fromEntries(
    entries.map(({ student, status, minutesLate, leftAt, note }) => [
      student.id,
      { status, minutesLate, leftAt, note },
    ]),
  );

/** In the order of the rolls, and with everybody named, so that nobody is left out unseen. */
export const entriesFrom = ({ entries }: Taken, marks: Marks): AttendanceEntryInput[] =>
  entries.map(({ student }) => ({ studentId: student.id, ...marks[student.id]! }));

/** Another status takes along only what still fits it. */
export function withStatus(before: AttendanceValue, status: AttendanceStatus): AttendanceValue {
  const there = status === 'present' || status === 'late';
  return {
    status,
    minutesLate: status === 'late' ? before.minutesLate : null,
    leftAt: there ? before.leftAt : null,
    note: before.note,
  };
}

export const sameMarks = (a: Marks, b: Marks) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([id, value]) => {
    const other = b[id];
    return (
      other !== undefined &&
      other.status === value.status &&
      other.minutesLate === value.minutesLate &&
      other.leftAt === value.leftAt &&
      other.note.trim() === value.note.trim()
    );
  });

export function countMarks(marks: Marks) {
  const counts = { unmarked: 0, present: 0, absent: 0, late: 0, excused: 0 };
  for (const { status } of Object.values(marks)) counts[status] += 1;
  return counts;
}

/** The same limits the API keeps, so that a mistake is shown before anything is sent. */
export function markProblems(
  { status, minutesLate, leftAt, note }: AttendanceValue,
  { policy, startsAt }: Pick<AttendanceRegister, 'policy' | 'startsAt'>,
) {
  const fields: Partial<Record<'minutesLate' | 'leftAt' | 'note', string>> = {};
  if (status === 'late' && minutesLate !== null) {
    if (!Number.isInteger(minutesLate) || minutesLate < 1) fields.minutesLate = 'number';
    else if (minutesLate < policy.lateAfterMinutes) fields.minutesLate = 'still_on_time';
    else if (minutesLate >= policy.absentAfterMinutes) fields.minutesLate = 'counts_as_absent';
  }
  if (leftAt !== null && (!isTime(leftAt) || leftAt <= startsAt)) fields.leftAt = 'outside_day';
  if (note.trim().length > limits.studentNote) fields.note = 'too_long';
  return fields;
}

/** Whether something read from the browser's storage really is a set of marks. */
export const isMarks = (value: unknown): value is Marks =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(
    (item: unknown) =>
      typeof item === 'object' &&
      item !== null &&
      statuses.includes((item as AttendanceValue).status) &&
      typeof (item as AttendanceValue).note === 'string' &&
      [(item as AttendanceValue).minutesLate, (item as AttendanceValue).leftAt].every(
        (part) => part === null || typeof part === 'number' || typeof part === 'string',
      ),
  );
