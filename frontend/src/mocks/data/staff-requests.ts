import type {
  Session,
  StaffCorrectionInput,
  StaffLeaveInput,
  StaffTaskProgress,
  StaffTaskStatus,
} from '@/api/types';
import { minuteAt } from '@/platform/staff/attendance';
import { clock, today } from '../clock';
import { conflict } from '../handlers/exam-commands';
import { fieldsProblem, nextId } from '../http';
import type { Fields } from '../rules/academics';
import {
  addedMinute,
  attendanceBook,
  auditStaff,
  balancesFor,
  employmentOf,
  historyLine,
  isBrokenDay,
  leaveDays,
  resultOfDay,
  staffRef,
  tellStaff,
  worksOn,
} from './staff';
import type { StaffCorrectionRow, StaffLeaveRow, StaffTaskRow } from './staff-types';
import { correctionsFrom } from './staff-views';
import type { Dataset } from './types';

type MemberRow = Dataset['members'][number];

const asked = (session: Session) => ({
  version: 1,
  status: 'pending' as const,
  requestedById: session.user.id,
  requestedAt: clock.now,
  decidedById: null,
  decidedAt: null,
  decisionNote: '',
});

/**
 * Asks for a day to be put right. The punches of the devices stay as they came: the request says
 * which one to leave out and what to add. A result that still makes no sense is refused here.
 */
export function askCorrection(
  data: Dataset,
  session: Session,
  member: MemberRow,
  body: Omit<StaffCorrectionInput, 'submissionKey'>,
): StaffCorrectionRow | Response {
  const { date, additions, ignored } = body;
  const reason = body.reason.trim();
  if (date > today()) return fieldsProblem({ date: 'future' });
  if (date < correctionsFrom(data)) return fieldsProblem({ date: 'too_old' });
  if (!worksOn(employmentOf(data, member.id), date)) return fieldsProblem({ date: 'not_employed' });
  if (additions.length + ignored.length === 0) return fieldsProblem({ additions: 'required' });
  const waits = data.staffCorrections.some(
    (row) => row.memberId === member.id && row.date === date && row.status === 'pending',
  );
  if (waits) return conflict('date', 'already_waiting');

  const book = attendanceBook(data);
  const before = book.day(member, date);
  const standing = before.punches.filter((punch) => !punch.ignored);
  const { from, to } = book.spanOf(member, date);
  const fields: Fields = {};
  const minutes = additions.map((added) => addedMinute(date, added));
  for (const [index, minute] of minutes.entries()) {
    const taken =
      minutes.indexOf(minute) < index ||
      standing.some(({ id, at }) => !ignored.includes(id) && minuteAt(at) === minute);
    if (minute > minuteAt(clock.now)) fields[`additions.${index}.time`] = 'future';
    else if (minute < from || minute >= to) fields[`additions.${index}.time`] = 'other_workday';
    else if (taken) fields[`additions.${index}.time`] = 'twice';
  }
  for (const [index, id] of ignored.entries()) {
    if (!standing.some((punch) => punch.id === id)) fields[`ignored.${index}`] = 'unknown';
  }
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);

  const change = { id: nextId(data, 'cor'), memberId: member.id, date, additions, ignored };
  const after = book.day(member, date, change);
  if (isBrokenDay(after)) return fieldsProblem({ additions: 'still_incomplete' });
  const row: StaffCorrectionRow = {
    ...change,
    ...asked(session),
    reason,
    before: resultOfDay(before),
    after: resultOfDay(after),
  };
  data.staffCorrections.push(row);
  const { name } = staffRef(data, member);
  auditStaff(data, session, 'submitted', 'staff_correction', row, name, { reason });
  tellStaff(
    data,
    {
      en: 'A correction of attendance waits for a decision',
      bn: 'হাজিরা সংশোধনের একটি আবেদন সিদ্ধান্তের অপেক্ষায়',
    },
    { permission: 'staff_attendance.decide' },
    'hr_corrections',
  );
  return row;
}

export function askLeave(
  data: Dataset,
  session: Session,
  member: MemberRow,
  { typeId, from, to, reason }: Omit<StaffLeaveInput, 'submissionKey'>,
): StaffLeaveRow | Response {
  const type = data.leaveTypes.find((row) => row.id === typeId && row.status === 'active');
  if (!type) return fieldsProblem({ typeId: 'unknown' });
  if (to < from) return fieldsProblem({ to: 'before_start' });
  if (from.slice(0, 4) !== to.slice(0, 4)) return fieldsProblem({ to: 'one_year' });
  if (from < correctionsFrom(data)) return fieldsProblem({ from: 'too_old' });
  const employment = employmentOf(data, member.id);
  if (!worksOn(employment, from) || !worksOn(employment, to)) {
    return fieldsProblem({ from: 'not_employed' });
  }
  const meets = data.staffLeaves.some(
    (row) =>
      row.memberId === member.id &&
      (row.status === 'pending' || row.status === 'approved') &&
      row.from <= to &&
      from <= row.to,
  );
  if (meets) return conflict('from', 'leave_overlap');
  const days = leaveDays(data, member.id, from, to);
  if (days === 0) return fieldsProblem({ from: 'no_duty_days' });
  const left = balancesFor(data, member.id, from.slice(0, 4)).find(
    (row) => row.type.id === typeId,
  )!.remainingDays;
  if (left !== null && days > left) return fieldsProblem({ typeId: 'leave_used_up' });
  const row: StaffLeaveRow = {
    id: nextId(data, 'lvr'),
    ...asked(session),
    memberId: member.id,
    typeId,
    paid: type.paid,
    from,
    to,
    days,
    reason: reason.trim(),
  };
  data.staffLeaves.push(row);
  auditStaff(data, session, 'submitted', 'staff_leave', row, staffRef(data, member).name);
  tellStaff(
    data,
    { en: 'A leave request waits for a decision', bn: 'ছুটির একটি আবেদন সিদ্ধান্তের অপেক্ষায়' },
    { permission: 'staff_leave.decide' },
    'hr_leave',
  );
  return row;
}

/** Where a task can go from here. The person does the work, the office can only call it off. */
const steps: Record<'own' | 'office', Record<StaffTaskStatus, StaffTaskStatus[]>> = {
  own: {
    assigned: ['in_progress', 'done'],
    in_progress: ['done'],
    done: ['in_progress'],
    cancelled: [],
  },
  office: {
    assigned: ['cancelled'],
    in_progress: ['cancelled'],
    done: ['assigned'],
    cancelled: ['assigned'],
  },
};

export const canMoveTask = (row: StaffTaskRow, side: keyof typeof steps, to: StaffTaskStatus) =>
  steps[side][row.status].includes(to);

export function moveTask(
  data: Dataset,
  session: Session,
  row: StaffTaskRow,
  { status, note }: Pick<StaffTaskProgress, 'status' | 'note'>,
) {
  const back = row.status === 'done' || row.status === 'cancelled';
  const action = back
    ? 'reopened'
    : (
        {
          in_progress: 'started',
          done: 'completed',
          cancelled: 'cancelled',
          assigned: 'reopened',
        } as const
      )[status];
  const change = {
    field: 'status',
    before: { en: row.status, bn: row.status },
    after: { en: status, bn: status },
  };
  row.status = status;
  row.version += 1;
  row.history.push(historyLine(session, action, note));
  auditStaff(data, session, 'status_changed', 'staff_task', row, row.title, { changes: [change] });
}
