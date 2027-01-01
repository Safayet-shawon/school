import type {
  Employee,
  EmployeeSummary,
  Session,
  StaffAttendanceMonth,
  StaffCorrection,
  StaffDayCounts,
  StaffDayRow,
  StaffDeviceEvent,
  StaffHome,
  StaffLeave,
  StaffPolicyRevision,
  StaffSchedule,
  StaffTask,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { addDays } from '@/shared/school-time';
import { today } from '../clock';
import { actorName } from './names';
import { payslipsOf } from './payroll';
import {
  aboutStaff,
  attendanceBook,
  attendanceFrom,
  balancesFor,
  devicesOf,
  employeeVersion,
  employmentOf,
  eventMember,
  historyView,
  isOwn,
  leaveName,
  refById,
  rulesFor,
  staffBy,
  staffOf,
  staffRef,
  upcomingDuties,
} from './staff';
import type {
  StaffCorrectionRow,
  StaffEventRow,
  StaffLeaveRow,
  StaffPolicyRow,
  StaffScheduleRow,
  StaffTaskRow,
} from './staff-types';
import type { Dataset } from './types';

type MemberRow = Dataset['members'][number];

/* --------------------------------------------------------------- Employees */

export function employeeSummary(data: Dataset, member: MemberRow): EmployeeSummary {
  const row = employmentOf(data, member.id);
  return {
    ...staffRef(data, member),
    category: member.category,
    employmentType: row?.type ?? null,
    employmentStatus: row?.status ?? null,
    joinedOn: row?.joinedOn ?? null,
    complete: Boolean(row?.type && row.joinedOn),
  };
}

const scheduleView = (
  data: Dataset,
  { memberId: _whose, byId, at, ...rest }: StaffScheduleRow,
): StaffSchedule => ({ ...rest, setBy: actorName(data, byId), setAt: at });

const schedulesOf = (data: Dataset, memberId: string) =>
  data.staffSchedules.filter((row) => row.memberId === memberId);

const scheduleNow = (data: Dataset, memberId: string) => {
  const rows = schedulesOf(data, memberId);
  const row = rows.filter(({ from }) => from <= today()).at(-1);
  return row ? scheduleView(data, row) : null;
};

export function employeeView(data: Dataset, session: Session, member: MemberRow): Employee {
  const row = employmentOf(data, member.id);
  const own = isOwn(session, member);
  const manages = canEverywhere(session, 'employees.manage') && !own;
  return {
    ...employeeSummary(data, member),
    version: employeeVersion(data, member),
    endedOn: row?.endedOn ?? null,
    contacts: row?.contacts ?? {
      phone: '',
      email: '',
      address: '',
      emergencyName: '',
      emergencyPhone: '',
    },
    roles: [
      ...new Set(
        data.assignments
          .filter((item) => item.memberId === member.id && !item.revokedAt)
          .map(({ role }) => role),
      ),
    ],
    schedule: scheduleNow(data, member.id),
    schedules: schedulesOf(data, member.id)
      .map((item) => scheduleView(data, item))
      .reverse(),
    responsibilities: data.staffTasks
      .filter((item) => item.memberId === member.id)
      .map((item) => taskView(data, session, item))
      .reverse(),
    leave: balancesFor(data, member.id, today().slice(0, 4)),
    history: historyView(data, row?.history ?? []),
    own,
    may: {
      edit: manages,
      schedule: manages,
      assign: manages,
      salary: canEverywhere(session, 'salaries.view'),
    },
  };
}

export const isOverdue = (row: StaffTaskRow) =>
  (row.status === 'assigned' || row.status === 'in_progress') &&
  row.until !== null &&
  row.until < today();

export function taskView(data: Dataset, session: Session, row: StaffTaskRow): StaffTask {
  const own = isOwn(session, staffBy(data, row.memberId)!);
  const { memberId, byId, at, history, ...rest } = row;
  const running = row.status === 'assigned' || row.status === 'in_progress';
  return {
    ...rest,
    employee: refById(data, memberId),
    overdue: isOverdue(row),
    assignedBy: actorName(data, byId),
    assignedAt: at,
    history: historyView(data, history),
    own,
    may: {
      progress: own && row.status !== 'cancelled',
      cancel: running && !own && canEverywhere(session, 'employees.manage'),
    },
  };
}

/* -------------------------------------------------------------- Attendance */

export function countsOf(rows: readonly StaffDayRow[]): StaffDayCounts {
  const count = (...wanted: StaffDayRow['day']['status'][]) =>
    rows.filter(({ day }) => wanted.includes(day.status)).length;
  return {
    expected: rows.filter(({ day }) => day.shift !== null).length,
    present: count('present'),
    late: count('late'),
    working: count('working'),
    absent: count('absent'),
    onLeave: count('on_leave'),
    incomplete: count('incomplete'),
    scheduled: count('scheduled'),
    off: count('off'),
  };
}

export const correctionsFrom = (data: Dataset) => {
  const earliest = addDays(today(), -rulesFor(data).correctionDays);
  return earliest > attendanceFrom ? earliest : attendanceFrom;
};

export function monthView(
  data: Dataset,
  session: Session,
  member: MemberRow,
  month: string,
): StaffAttendanceMonth {
  return {
    employee: staffRef(data, member),
    month,
    ...attendanceBook(data).month(member, month),
    own: isOwn(session, member),
    correctionsFrom: correctionsFrom(data),
  };
}

/** Whoever asked and whoever it is about never decides. */
export const isParty = (
  data: Dataset,
  session: Session,
  row: { memberId: string; requestedById: string },
) => row.requestedById === session.user.id || isOwn(session, staffBy(data, row.memberId)!);

const decided = (
  data: Dataset,
  session: Session,
  row: StaffCorrectionRow | StaffLeaveRow,
  permission: Parameters<typeof canEverywhere>[1],
) => {
  const own = isParty(data, session, row);
  return {
    requestedBy: actorName(data, row.requestedById),
    requestedAt: row.requestedAt,
    decidedBy: row.decidedById ? actorName(data, row.decidedById) : null,
    decidedAt: row.decidedAt,
    decisionNote: row.decisionNote,
    own,
    decide: row.status === 'pending' && !own && canEverywhere(session, permission),
  };
};

export function correctionView(
  data: Dataset,
  session: Session,
  row: StaffCorrectionRow,
  book = attendanceBook(data),
): StaffCorrection {
  const member = staffBy(data, row.memberId)!;
  const { decide, ...facts } = decided(data, session, row, 'staff_attendance.decide');
  const { punches } = book.day(member, row.date);
  return {
    id: row.id,
    version: row.version,
    employee: staffRef(data, member),
    date: row.date,
    additions: row.additions,
    ignored: punches.filter(({ id }) => row.ignored.includes(id)),
    reason: row.reason,
    status: row.status,
    before: row.before,
    after: row.after,
    ...facts,
    may: { decide, cancel: row.status === 'pending' && isOwn(session, member) },
  };
}

export const leaveCanEnd = (row: StaffLeaveRow) =>
  row.status === 'pending' || (row.status === 'approved' && row.from > today());

export function leaveView(data: Dataset, session: Session, row: StaffLeaveRow): StaffLeave {
  const member = staffBy(data, row.memberId)!;
  const { decide, ...facts } = decided(data, session, row, 'staff_leave.decide');
  return {
    id: row.id,
    version: row.version,
    employee: staffRef(data, member),
    type: { id: row.typeId, name: leaveName(data, row.typeId) },
    paid: row.paid,
    from: row.from,
    to: row.to,
    days: row.days,
    reason: row.reason,
    status: row.status,
    balance:
      balancesFor(data, row.memberId, row.from.slice(0, 4)).find(
        ({ type }) => type.id === row.typeId,
      ) ?? null,
    ...facts,
    may: { decide, cancel: isOwn(session, member) && leaveCanEnd(row) },
  };
}

export function eventView(data: Dataset, session: Session, row: StaffEventRow): StaffDeviceEvent {
  const member = eventMember(data, row);
  const own = Boolean(member && isOwn(session, member));
  const { decidedById, ...rest } = row;
  return {
    ...rest,
    device: devicesOf(data).find(({ id }) => id === row.deviceId)?.name ?? null,
    employee: member ? staffRef(data, member) : null,
    decidedBy: decidedById ? actorName(data, decidedById) : null,
    own,
    may: {
      decide:
        row.status === 'clock_difference' &&
        !own &&
        canEverywhere(session, 'staff_attendance.decide'),
    },
  };
}

export const policyView = (
  data: Dataset,
  { byId, at, ...row }: StaffPolicyRow,
): StaffPolicyRevision => ({ ...row, setBy: actorName(data, byId), setAt: at });

/* ------------------------------------------------------------------- Lists */

type Params = URLSearchParams;

/** The people a list is about: a search and a department, both optional. */
export const peopleFor = (data: Dataset, params: Params) =>
  staffOf(data).filter(
    (member) =>
      aboutStaff(data, member, params.get('q')) &&
      (!params.get('department') || member.department.en === params.get('department')),
  );

export const employeesFor = (data: Dataset, params: Params) => {
  const is = (key: string, value: string | null) => !params.get(key) || params.get(key) === value;
  return peopleFor(data, params)
    .map((member) => employeeSummary(data, member))
    .filter(
      (row) =>
        is('status', row.employmentStatus) &&
        is('type', row.employmentType) &&
        is('category', row.category) &&
        is('complete', row.complete ? 'yes' : 'no'),
    );
};

const worked = (data: Dataset, member: MemberRow, from: string, to: string) => {
  const row = employmentOf(data, member.id);
  return (row?.joinedOn ?? '') <= to && (row?.endedOn ?? '9999') >= from;
};

/** With one book for many days, the records are sorted once and not for every day. */
export function dayRowsFor(
  data: Dataset,
  params: Params,
  date: string,
  book = attendanceBook(data),
): StaffDayRow[] {
  return peopleFor(data, params)
    .filter((member) => worked(data, member, date, date))
    .map((member) => ({ employee: staffRef(data, member), day: book.day(member, date) }));
}

export function monthRowsFor(data: Dataset, params: Params, month: string) {
  const book = attendanceBook(data);
  return peopleFor(data, params)
    .filter((member) => worked(data, member, `${month}-01`, `${month}-31`))
    .map((member) => ({
      employee: staffRef(data, member),
      summary: book.month(member, month).summary,
    }));
}

/** What waits for a decision first, and within that the newest. */
export const requestsFor = <T extends StaffCorrectionRow | StaffLeaveRow>(
  data: Dataset,
  rows: readonly T[],
  params: Params,
) =>
  rows
    .filter(
      (row) =>
        (!params.get('status') || row.status === params.get('status')) &&
        aboutStaff(data, staffBy(data, row.memberId)!, params.get('q')),
    )
    .sort(
      (a, b) =>
        Number(b.status === 'pending') - Number(a.status === 'pending') ||
        b.requestedAt.localeCompare(a.requestedAt),
    );

/* --------------------------------------------------------------- Self-service */

export function homeView(data: Dataset, session: Session, member: MemberRow): StaffHome {
  const row = employmentOf(data, member.id);
  const book = attendanceBook(data);
  const waiting = (rows: readonly { memberId: string; status: string }[]) =>
    rows.filter((item) => item.memberId === member.id && item.status === 'pending').length;
  return {
    employee: staffRef(data, member),
    employmentType: row?.type ?? null,
    joinedOn: row?.joinedOn ?? null,
    today: book.day(member, today()),
    upcoming: upcomingDuties(data, member, 7),
    schedule: scheduleNow(data, member.id),
    month: book.month(member, today().slice(0, 7)).summary,
    balances: balancesFor(data, member.id, today().slice(0, 4)),
    tasks: data.staffTasks
      .filter(
        (item) =>
          item.memberId === member.id &&
          (item.status === 'assigned' || item.status === 'in_progress'),
      )
      .map((item) => taskView(data, session, item)),
    waiting: {
      corrections: waiting(data.staffCorrections),
      leave: waiting(data.staffLeaves),
    },
    latestPayslip: payslipsOf(data, member.id)[0] ?? null,
  };
}
