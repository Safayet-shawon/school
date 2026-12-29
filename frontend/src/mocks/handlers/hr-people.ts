import type {
  EmployeeInput,
  EmployeePage,
  LeaveTypeInput,
  LeaveTypeUpdate,
  PayComponentInput,
  PayComponentUpdate,
  SalaryInput,
  Session,
  StaffPolicyInput,
  StaffScheduleInput,
  StaffTaskInput,
  StaffTaskProgress,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { sumOf } from '@/platform/finance/money';
import { dutiesClash, dutyFor, shiftOf } from '@/platform/staff/attendance';
import { addDays, minutesOf } from '@/shared/school-time';
import { clock, today } from '../clock';
import { changesBetween } from '../data/audit';
import {
  earliestSalaryMonth,
  nextMonth,
  runSummary,
  openMonths,
  salaryView,
} from '../data/payroll';
import {
  aboutStaff,
  attendanceFrom,
  auditStaff,
  departmentsOf,
  employeeVersion,
  employmentFor,
  employmentOf,
  employmentTouched,
  historyLine,
  isBrokenDay,
  isOwn,
  scheduleOn,
  staffBy,
  staffOf,
  staffRef,
  tellStaff,
} from '../data/staff';
import { canMoveTask, moveTask } from '../data/staff-requests';
import type { LeaveTypeRow, PayComponentRow } from '../data/staff-types';
import {
  countsOf,
  dayRowsFor,
  employeesFor,
  employeeSummary,
  employeeView,
  isOverdue,
  policyView,
  taskView,
} from '../data/staff-views';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, paginate, queryOf, stale } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { amount } from './finance-billing';
import { change, creation, reading } from './finance-commands';
import { command, month, note, reason, taskProgress } from './staff-shapes';

type MemberRow = Dataset['members'][number];

/** Nobody writes in the own record, not even somebody who writes in all the others. */
const notOwn = (session: Session, member: MemberRow) =>
  isOwn(session, member) ? { fields: { record: 'own_record' } } : null;

/** An employee is two rows, so the version is looked up here and not in the row. */
const changedMeanwhile = (data: Dataset, member: MemberRow, body: { version: number }) =>
  body.version === employeeVersion(data, member) ? null : stale();

const findStaff = (data: Dataset, _context: unknown, params: Record<string, string>) =>
  staffBy(data, params.employeeId);

const sameName = (a: { en: string; bn: string }, b: { en: string; bn: string }) =>
  a.en.trim().toLowerCase() === b.en.trim().toLowerCase() || a.bn.trim() === b.bn.trim();
const trimmed = ({ en, bn }: { en: string; bn: string }) => ({ en: en.trim(), bn: bn.trim() });

/* --------------------------------------------------------------- Employees */

const employment = change<EmployeeInput, MemberRow>({
  method: 'put',
  path: '/hr/employees/:employeeId',
  permission: 'employees.manage',
  shape: {
    ...command,
    title: shape.bothNames,
    department: shape.bothNames,
    employmentType: shape.oneOf(['permanent', 'probation', 'contract', 'part_time']),
    employmentStatus: shape.oneOf(['active', 'on_notice', 'ended']),
    joinedOn: shape.day,
    endedOn: shape.nullable(shape.day),
    contacts: shape.record({
      phone: shape.words(30),
      email: shape.words(120),
      address: shape.words(300),
      emergencyName: shape.words(120),
      emergencyPhone: shape.words(30),
    }),
    reason: note,
  },
  find: findStaff,
  refusal: ({ context, data, row, body }) =>
    notOwn(context.session, row) ?? changedMeanwhile(data, row, body),
  run: ({ context, data, row, body }) => {
    const { joinedOn, endedOn, employmentStatus } = body;
    if (joinedOn > addDays(today(), 366)) return fieldsProblem({ joinedOn: 'too_late' });
    if (employmentStatus === 'ended' && !endedOn) return fieldsProblem({ endedOn: 'required' });
    if (employmentStatus === 'ended' && endedOn! > today()) {
      return fieldsProblem({ endedOn: 'future' });
    }
    if (employmentStatus === 'active' && endedOn) return fieldsProblem({ endedOn: 'not_ended' });
    if (endedOn && endedOn < joinedOn) return fieldsProblem({ endedOn: 'before_start' });
    const { email } = body.contacts;
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      return fieldsProblem({ 'contacts.email': 'malformed' });
    }
    const { session } = context;
    const known = employmentFor(data, row.id);
    const after = {
      title: trimmed(body.title),
      department: trimmed(body.department),
      employmentType: body.employmentType,
      employmentStatus,
      joinedOn,
      endedOn,
    };
    const changes = changesBetween(
      data,
      {
        title: row.title,
        department: row.department,
        employmentType: known.type,
        employmentStatus: known.status,
        joinedOn: known.joinedOn,
        endedOn: known.endedOn,
      },
      after,
    );
    // The history says that the contacts changed. The numbers themselves stay in the record.
    if (JSON.stringify(known.contacts) !== JSON.stringify(body.contacts)) {
      changes.push({ field: 'contacts', before: null, after: null });
    }
    const first = known.joinedOn === null;
    // Title and department belong to the membership, so every other page follows.
    row.title = after.title;
    row.department = after.department;
    known.type = body.employmentType;
    known.status = employmentStatus;
    known.joinedOn = joinedOn;
    known.endedOn = endedOn;
    known.contacts = {
      phone: body.contacts.phone.trim(),
      email: email.trim(),
      address: body.contacts.address.trim(),
      emergencyName: body.contacts.emergencyName.trim(),
      emergencyPhone: body.contacts.emergencyPhone.trim(),
    };
    employmentTouched(
      data,
      row.id,
      historyLine(session, first ? 'created' : 'updated', body.reason),
    );
    const { name } = staffRef(data, row);
    auditStaff(data, session, first ? 'created' : 'updated', 'employee', row, name, {
      changes,
      reason: body.reason,
    });
  },
  view: ({ context, data, row }) => employeeView(data, context.session, row),
});

const longestDuty = 16 * 60;

function scheduleProblem(data: Dataset, member: MemberRow, body: StaffScheduleInput) {
  const { from, days } = body;
  const own = data.staffSchedules.filter((row) => row.memberId === member.id);
  if (from < (own.length === 0 ? attendanceFrom : today())) return fieldsProblem({ from: 'past' });
  const last = own.at(-1);
  if (last && last.from === from) return conflict('from', 'schedule_exists');
  if (last && last.from > from) return conflict('from', 'later_exists');
  if (days.length === 0) return fieldsProblem({ days: 'required' });
  const fields: Fields = {};
  for (const [index, duty] of days.entries()) {
    const at = `days.${index}`;
    const { start, end } = shiftOf(from, duty);
    if (days.findIndex(({ weekday }) => weekday === duty.weekday) < index) {
      fields[`${at}.weekday`] = 'twice';
    }
    if (end - start > longestDuty) fields[`${at}.endsAt`] = 'long_duty';
  }
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);
  if (dutiesClash(days)) return fieldsProblem({ days: 'duty_overlap' });
  // The last night of the old schedule may still run when the new one begins.
  const eve = addDays(from, -1);
  const before = dutyFor(scheduleOn(data, member.id, eve)?.days ?? [], eve);
  const first = dutyFor(days, from);
  if (before && first && shiftOf(eve, before).end > shiftOf(from, first).start) {
    return fieldsProblem({ from: 'duty_overlap' });
  }
  return null;
}

const schedule = change<StaffScheduleInput, MemberRow>({
  path: '/hr/employees/:employeeId/schedules',
  permission: 'employees.manage',
  shape: {
    ...command,
    from: shape.day,
    days: shape.list(
      shape.record({ weekday: shape.weekday, startsAt: shape.time, endsAt: shape.time }),
      { most: 7, tooMany: 'too_many' },
    ),
    note,
  },
  find: findStaff,
  refusal: ({ context, data, row, body }) =>
    notOwn(context.session, row) ?? changedMeanwhile(data, row, body),
  run: ({ context, data, row, body }) => {
    const problem = scheduleProblem(data, row, body);
    if (problem) return problem;
    const id = nextId(data, 'sch');
    data.staffSchedules.push({
      id,
      memberId: row.id,
      from: body.from,
      days: [...body.days].sort(
        (a, b) => a.weekday - b.weekday || minutesOf(a.startsAt) - minutesOf(b.startsAt),
      ),
      note: body.note.trim(),
      byId: context.session.user.id,
      at: clock.now,
    });
    employmentTouched(data, row.id, historyLine(context.session, 'updated', body.note));
    const { name } = staffRef(data, row);
    auditStaff(data, context.session, 'created', 'staff_schedule', { id }, name, {
      changes: [{ field: 'effectiveFrom', before: null, after: { en: body.from, bn: body.from } }],
    });
    tellStaff(
      data,
      { en: 'Your duty schedule has changed', bn: 'আপনার দায়িত্বের সময়সূচি বদলেছে' },
      { userId: row.userId },
      'my_work',
    );
  },
  view: ({ context, data, row }) => employeeView(data, context.session, row),
});

/* ------------------------------------------------------------------ Salary */

const salaryOf = (data: Dataset, session: Session, member: MemberRow) => {
  const rows = data.salaries.filter((row) => row.memberId === member.id);
  const now = rows.filter((row) => row.month <= today().slice(0, 7)).at(-1);
  const own = isOwn(session, member);
  return {
    employee: staffRef(data, member),
    version: employeeVersion(data, member),
    current: now ? salaryView(data, now) : null,
    revisions: rows.map((row) => salaryView(data, row)).reverse(),
    earliestMonth: earliestSalaryMonth(data, member.id),
    own,
    may: { change: canEverywhere(session, 'salaries.manage') && !own },
  };
};

const setSalary = change<SalaryInput, MemberRow>({
  path: '/hr/employees/:employeeId/salary',
  permission: 'salaries.manage',
  shape: {
    ...command,
    month,
    baseMinor: amount,
    lines: shape.list(shape.record({ componentId: shape.id, amountMinor: amount }), {
      most: 20,
      tooMany: 'too_many',
    }),
    reason,
  },
  find: findStaff,
  refusal: ({ context, data, row, body }) =>
    notOwn(context.session, row) ?? changedMeanwhile(data, row, body),
  run: ({ context, data, row, body }) => {
    if (!employmentOf(data, row.id)?.joinedOn) return conflict('record', 'details_missing');
    if (body.month < earliestSalaryMonth(data, row.id))
      return fieldsProblem({ month: 'too_early' });
    if (body.month > nextMonth(today().slice(0, 7), 12))
      return fieldsProblem({ month: 'too_late' });
    const known = data.salaries.filter((item) => item.memberId === row.id).at(-1)?.lines ?? [];
    const fields: Fields = {};
    const kinds = body.lines.map(({ componentId }, index) => {
      const component = data.payComponents.find(
        (item) =>
          item.id === componentId &&
          (item.status === 'active' || known.some((line) => line.componentId === componentId)),
      );
      const place = `lines.${index}.componentId`;
      if (!component) fields[place] = 'unknown';
      else if (body.lines.findIndex((line) => line.componentId === componentId) < index) {
        fields[place] = 'twice';
      }
      return component?.kind;
    });
    if (Object.keys(fields).length > 0) return fieldsProblem(fields);
    const kept = sumOf(
      body.lines.map((line, index) => (kinds[index] === 'deduction' ? line.amountMinor : 0)),
      (minor) => minor,
    );
    const added = sumOf(body.lines, (line) => line.amountMinor) - kept;
    if (kept > body.baseMinor + added) return fieldsProblem({ lines: 'net_below_zero' });
    const { session } = context;
    const id = nextId(data, 'sal');
    data.salaries.push({
      id,
      memberId: row.id,
      month: body.month,
      baseMinor: body.baseMinor,
      lines: body.lines.map(({ componentId, amountMinor }) => ({ componentId, amountMinor })),
      reason: body.reason.trim(),
      byId: session.user.id,
      at: clock.now,
    });
    const employmentRow = employmentFor(data, row.id);
    employmentRow.version += 1;
    // Neither an amount nor the reason, which may well name one, reaches the general history.
    auditStaff(data, session, 'created', 'salary', { id }, staffRef(data, row).name, {
      changes: [{ field: 'month', before: null, after: { en: body.month, bn: body.month } }],
    });
  },
  view: ({ context, data, row }) => salaryOf(data, context.session, row),
});

/* ------------------------------------------------------- Kinds of leave and pay */

const leaveTypeView = ({ id, version, name, paid, yearlyDays, status }: LeaveTypeRow) => ({
  id,
  version,
  name,
  paid,
  yearlyDays,
  status,
});
const componentView = ({ id, version, name, kind, status }: PayComponentRow) => ({
  id,
  version,
  name,
  kind,
  status,
});
const statusCheck = shape.oneOf(['active', 'archived']);
const yearlyDays = shape.nullable(shape.whole(1, 366));

const setup = [
  reading('/hr/leave/types', 'staff_leave.manage', (context) => ({
    items: context.empty ? [] : context.read().leaveTypes.map(leaveTypeView),
  })),
  creation<LeaveTypeInput, LeaveTypeRow>({
    path: '/hr/leave/types',
    permission: 'staff_leave.manage',
    shape: {
      name: shape.bothNames,
      paid: shape.flag,
      yearlyDays,
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      if (data.leaveTypes.some((row) => sameName(row.name, body.name))) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const row: LeaveTypeRow = {
        id: nextId(data, 'lvt'),
        version: 1,
        name: trimmed(body.name),
        paid: body.paid,
        yearlyDays: body.yearlyDays,
        status: 'active',
      };
      data.leaveTypes.push(row);
      auditStaff(data, context.session, 'created', 'leave_type', row, row.name);
      return row;
    },
    find: (data, _context, id) => data.leaveTypes.find((row) => row.id === id),
    view: ({ row }) => leaveTypeView(row),
  }),
  change<LeaveTypeUpdate, LeaveTypeRow>({
    method: 'put',
    path: '/hr/leave/types/:typeId',
    permission: 'staff_leave.manage',
    shape: {
      ...command,
      name: shape.bothNames,
      paid: shape.flag,
      yearlyDays,
      status: statusCheck,
    },
    find: (data, _context, { typeId }) => data.leaveTypes.find((row) => row.id === typeId),
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      if (data.leaveTypes.some((other) => other !== row && sameName(other.name, body.name))) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const next = {
        name: trimmed(body.name),
        paid: body.paid,
        yearlyDays: body.yearlyDays,
        status: body.status,
      };
      const changes = changesBetween(data, row, next);
      Object.assign(row, next, { version: row.version + 1 });
      auditStaff(data, context.session, 'updated', 'leave_type', row, row.name, { changes });
    },
    view: ({ row }) => leaveTypeView(row),
  }),
  reading('/hr/pay-components', 'salaries.view', (context) => ({
    items: context.empty ? [] : context.read().payComponents.map(componentView),
    may: { edit: canEverywhere(context.session, 'salaries.manage') },
  })),
  creation<PayComponentInput, PayComponentRow>({
    path: '/hr/pay-components',
    permission: 'salaries.manage',
    shape: {
      name: shape.bothNames,
      kind: shape.oneOf(['allowance', 'deduction']),
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      if (data.payComponents.some((row) => sameName(row.name, body.name))) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const row: PayComponentRow = {
        id: nextId(data, 'pcm'),
        version: 1,
        name: trimmed(body.name),
        kind: body.kind,
        status: 'active',
      };
      data.payComponents.push(row);
      auditStaff(data, context.session, 'created', 'pay_component', row, row.name);
      return row;
    },
    find: (data, _context, id) => data.payComponents.find((row) => row.id === id),
    view: ({ row }) => componentView(row),
  }),
  change<PayComponentUpdate, PayComponentRow>({
    method: 'put',
    path: '/hr/pay-components/:componentId',
    permission: 'salaries.manage',
    shape: { ...command, name: shape.bothNames, status: statusCheck },
    find: (data, _context, { componentId }) =>
      data.payComponents.find((row) => row.id === componentId),
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      if (data.payComponents.some((other) => other !== row && sameName(other.name, body.name))) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const next = { name: trimmed(body.name), status: body.status };
      const changes = changesBetween(data, row, next);
      Object.assign(row, next, { version: row.version + 1 });
      auditStaff(data, context.session, 'updated', 'pay_component', row, row.name, { changes });
    },
    view: ({ row }) => componentView(row),
  }),
];

/* ------------------------------------------------------------------- Rules */

const policyOf = (data: Dataset, session: Session) => {
  const rows = data.staffPolicies.map((row) => policyView(data, row));
  return {
    current: rows.filter((row) => row.from <= today()).at(-1) ?? rows[0]!,
    revisions: [...rows].reverse(),
    attendanceFrom,
    may: { edit: canEverywhere(session, 'staff_attendance.manage') },
  };
};

const policy = [
  reading('/hr/policy', 'staff_attendance.view', (context) =>
    policyOf(context.read(), context.session),
  ),
  creation<StaffPolicyInput, Dataset['staffPolicies'][number]>({
    path: '/hr/policy',
    permission: 'staff_attendance.manage',
    shape: {
      from: shape.day,
      graceMinutes: shape.whole(0, 60),
      clockDifferenceMinutes: shape.whole(1, 120),
      correctionDays: shape.whole(1, 90),
      unpaidDayDivisor: shape.whole(1, 31),
      latesPerDay: shape.nullable(shape.whole(1, 31)),
      reason,
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      if (body.from < today()) return fieldsProblem({ from: 'past' });
      const last = data.staffPolicies.at(-1)!;
      if (last.from === body.from) return conflict('from', 'schedule_exists');
      if (last.from > body.from) return conflict('from', 'later_exists');
      const values = {
        from: body.from,
        graceMinutes: body.graceMinutes,
        clockDifferenceMinutes: body.clockDifferenceMinutes,
        correctionDays: body.correctionDays,
        unpaidDayDivisor: body.unpaidDayDivisor,
        latesPerDay: body.latesPerDay,
      };
      const row = {
        ...values,
        id: nextId(data, 'spl'),
        reason: body.reason.trim(),
        byId: context.session.user.id,
        at: clock.now,
      };
      const changes = changesBetween(data, last, values);
      data.staffPolicies.push(row);
      const name = { en: `Staff rules from ${row.from}`, bn: `${row.from} থেকে কর্মী নীতিমালা` };
      auditStaff(data, context.session, 'created', 'staff_policy', row, name, {
        changes,
        reason: row.reason,
      });
      return row;
    },
    find: (data, _context, id) => data.staffPolicies.find((row) => row.id === id),
    view: ({ context, data }) => policyOf(data, context.session),
  }),
];

/* ------------------------------------------------------------------- Tasks */

const tasks = [
  reading('/hr/tasks', 'employees.view', (context, request) => {
    const wrong = filtersOf(
      request,
      { status: ['assigned', 'in_progress', 'done', 'cancelled'], kind: ['duty', 'task'] },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const params = queryOf(request);
    const q = params.get('q')?.trim().toLowerCase() ?? '';
    const is = (key: string, value: string) => !params.get(key) || params.get(key) === value;
    const rows = data.staffTasks
      .filter(
        (row) =>
          is('status', row.status) &&
          is('kind', row.kind) &&
          is('employeeId', row.memberId) &&
          (row.title.en.toLowerCase().includes(q) ||
            row.title.bn.includes(q) ||
            aboutStaff(data, staffBy(data, row.memberId)!, q)),
      )
      .sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || b.at.localeCompare(a.at));
    const { items, pageInfo } = paginate(context.empty ? [] : rows, request);
    return { items: items.map((row) => taskView(data, context.session, row)), pageInfo };
  }),
  creation<StaffTaskInput, Dataset['staffTasks'][number]>({
    path: '/hr/tasks',
    permission: 'employees.manage',
    shape: {
      employeeId: shape.id,
      kind: shape.oneOf(['duty', 'task']),
      title: shape.bothNames,
      details: note,
      from: shape.day,
      until: shape.nullable(shape.day),
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      const { session } = context;
      const member = staffBy(data, body.employeeId);
      if (!member || employmentOf(data, member.id)?.status === 'ended') {
        return fieldsProblem({ employeeId: 'unknown' });
      }
      if (isOwn(session, member)) return conflict('employeeId', 'own_record');
      if (body.until && body.until < body.from) return fieldsProblem({ until: 'before_start' });
      if (body.until && body.until < today()) return fieldsProblem({ until: 'past' });
      const row = {
        id: nextId(data, 'tsk'),
        version: 1,
        memberId: member.id,
        kind: body.kind,
        title: trimmed(body.title),
        details: body.details.trim(),
        from: body.from,
        until: body.until,
        status: 'assigned' as const,
        byId: session.user.id,
        at: clock.now,
        history: [historyLine(session, 'created')],
      };
      data.staffTasks.push(row);
      auditStaff(data, session, 'assigned', 'staff_task', row, row.title);
      tellStaff(
        data,
        { en: 'You have a new duty or task', bn: 'আপনাকে নতুন একটি দায়িত্ব বা কাজ দেওয়া হয়েছে' },
        { userId: member.userId },
        'my_tasks',
      );
      return row;
    },
    find: (data, _context, id) => data.staffTasks.find((row) => row.id === id),
    view: ({ context, data, row }) => taskView(data, context.session, row),
  }),
  change<StaffTaskProgress, Dataset['staffTasks'][number]>({
    path: '/hr/tasks/:taskId/status',
    permission: 'employees.manage',
    shape: taskProgress,
    find: (data, _context, { taskId }) => data.staffTasks.find((row) => row.id === taskId),
    refusal: ({ context, data, row, body }) => {
      const problem: Fields | null = isOwn(context.session, staffBy(data, row.memberId)!)
        ? { record: 'own_record' }
        : canMoveTask(row, 'office', body.status)
          ? null
          : { status: 'state' };
      return problem && { fields: problem };
    },
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => moveTask(data, context.session, row, body),
    view: ({ context, data, row }) => taskView(data, context.session, row),
  }),
];

/* ---------------------------------------------------------------- Overview */

const problems = new Set([
  'conflicting',
  'unknown_employee',
  'unknown_device',
  'wrong_school',
  'invalid_time',
]);

const overview = reading('/hr/overview', 'employees.view', (context) => {
  const data = context.read();
  const everybody = new URLSearchParams();
  const rows = context.empty ? [] : dayRowsFor(data, everybody, today());
  const late = (row: (typeof rows)[number]) =>
    row.day.status === 'scheduled' && row.day.shift!.startsAt < clock.now;
  // Yesterday counts too, because a missing departure shows only when the day is over.
  const yesterday = context.empty ? [] : dayRowsFor(data, everybody, addDays(today(), -1));
  const exceptions = [
    ...rows.filter(
      (row) =>
        late(row) ||
        ['late', 'absent', 'incomplete'].includes(row.day.status) ||
        row.day.lateMinutes > 0,
    ),
    ...yesterday.filter((row) => isBrokenDay(row.day) && !row.day.correctionWaiting),
  ];
  const waiting = (list: readonly { status: string }[]) =>
    context.empty ? 0 : list.filter(({ status }) => status === 'pending').length;
  const people = context.empty ? [] : staffOf(data);
  const prepares =
    canEverywhere(context.session, 'payroll.prepare') ||
    canEverywhere(context.session, 'payroll.approve');
  const latest = context.empty ? undefined : data.payrollRuns.at(-1);
  return {
    date: today(),
    employees: people.filter((row) => employmentOf(data, row.id)?.status !== 'ended').length,
    detailsMissing: people.filter((row) => !employeeSummary(data, row).complete).length,
    today: countsOf(rows),
    waiting: {
      corrections: waiting(data.staffCorrections),
      leave: waiting(data.staffLeaves),
      clockEvents: data.staffEvents.filter(({ status }) => status === 'clock_difference').length,
      deviceProblems: data.staffEvents.filter(
        (row) => problems.has(row.status) && row.receivedAt.startsWith(today()),
      ).length,
    },
    onLeave: rows.filter(({ day }) => day.status === 'on_leave').map(({ employee }) => employee),
    exceptions,
    tasksOverdue: data.staffTasks.filter(isOverdue).length,
    payroll: prepares
      ? {
          nextMonth: openMonths(data)[0] ?? null,
          latest: latest ? runSummary(data, latest) : null,
        }
      : null,
  };
});

export const hrPeopleHandlers = [
  overview,
  reading('/hr/employees', 'employees.view', (context, request): EmployeePage | Response => {
    const wrong = filtersOf(
      request,
      {
        status: ['active', 'on_notice', 'ended'],
        type: ['permanent', 'probation', 'contract', 'part_time'],
        category: ['leadership', 'teacher', 'staff'],
        complete: ['yes', 'no'],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const rows = context.empty ? [] : employeesFor(data, queryOf(request));
    return { ...paginate(rows, request), departments: departmentsOf(data) };
  }),
  reading('/hr/employees/:employeeId', 'employees.view', (context, _request, { employeeId }) => {
    const data = context.read();
    const member = staffBy(data, employeeId);
    return member ? employeeView(data, context.session, member) : missing();
  }),
  employment,
  schedule,
  reading('/hr/employees/:employeeId/salary', 'salaries.view', (context, _request, params) => {
    const data = context.read();
    const member = staffBy(data, params.employeeId);
    return member ? salaryOf(data, context.session, member) : missing();
  }),
  setSalary,
  ...setup,
  ...policy,
  ...tasks,
];
