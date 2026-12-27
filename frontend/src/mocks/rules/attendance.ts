import type {
  AttendanceBasis,
  AttendanceEntryInput,
  AttendancePolicy,
  AttendanceTally,
} from '@/api/types';
import type { RegisterEntryRow } from '../data/types';
import type { Fields } from './academics';

/** One register or one student while the figures are being added up. */
export interface Sum {
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Late students who count as present by the rules of their own date. */
  attended: number;
  counted: number;
}

export const emptySum = (): Sum => ({
  present: 0,
  late: 0,
  absent: 0,
  excused: 0,
  attended: 0,
  counted: 0,
});

/**
 * Adds one mark, by the rules that were in force on its date. An excused student is left out or
 * counts as absent, as the policy says. An unmarked one never counts, in either direction.
 */
export function addMark(
  sum: Sum,
  { status }: Pick<RegisterEntryRow, 'status'>,
  rules: Pick<AttendancePolicy, 'lateCountsAsPresent' | 'excused'>,
) {
  if (status === 'unmarked') return;
  sum[status] += 1;
  if (status !== 'excused' || rules.excused === 'absent') sum.counted += 1;
  if (status === 'present' || (status === 'late' && rules.lateCountsAsPresent)) sum.attended += 1;
}

/** Without anything to count there is no percentage, and zero would be a wrong one. */
export const tallyOf = (sum: Sum): AttendanceTally => ({
  counted: sum.counted,
  attended: sum.attended,
  present: sum.present,
  late: sum.late,
  absent: sum.absent,
  excused: sum.excused,
  percent: sum.counted === 0 ? null : Math.round((sum.attended / sum.counted) * 1000) / 10,
});

/** What one unit is. A range over which the rule changed says so. */
export function basisOf(rules: readonly Pick<AttendancePolicy, 'countBy'>[]): AttendanceBasis {
  const kinds = new Set(rules.map((item) => item.countBy));
  return kinds.size > 1 ? 'mixed' : [...kinds][0]!;
}

interface Checked {
  roster: ReadonlySet<string>;
  rules: AttendancePolicy;
  startsAt: string;
  /** The end of the shift. Nobody leaves later than that. */
  until: string;
  /** Every student of the roster has to be named and marked. */
  complete: boolean;
}

/** What is wrong with the marks of a register, each with its place in the request. */
export function entryProblems(
  entries: readonly AttendanceEntryInput[],
  { roster, rules, startsAt, until, complete }: Checked,
): Fields {
  const fields: Fields = {};
  const seen = new Set<string>();
  entries.forEach((entry, index) => {
    const at = `entries.${index}`;
    if (!roster.has(entry.studentId)) fields[`${at}.studentId`] = 'not_in_section';
    else if (seen.has(entry.studentId)) fields[`${at}.studentId`] = 'twice';
    seen.add(entry.studentId);
    if (complete && entry.status === 'unmarked') fields[`${at}.status`] = 'unmarked';
    if (entry.minutesLate !== null) {
      if (entry.status !== 'late') fields[`${at}.minutesLate`] = 'not_late';
      else if (entry.minutesLate < rules.lateAfterMinutes) {
        fields[`${at}.minutesLate`] = 'still_on_time';
      } else if (entry.minutesLate >= rules.absentAfterMinutes) {
        fields[`${at}.minutesLate`] = 'counts_as_absent';
      }
    }
    if (entry.leftAt !== null) {
      if (!rules.trackEarlyExit) fields[`${at}.leftAt`] = 'not_tracked';
      else if (entry.status !== 'present' && entry.status !== 'late') {
        fields[`${at}.leftAt`] = 'not_there';
      } else if (entry.leftAt <= startsAt || entry.leftAt > until) {
        fields[`${at}.leftAt`] = 'outside_day';
      }
    }
  });
  if (complete && [...roster].some((id) => !seen.has(id))) fields.entries = 'left_out';
  return fields;
}
