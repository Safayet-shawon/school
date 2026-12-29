import type {
  Session,
  StaffCorrectionForInput,
  StaffDailyPage,
  StaffDecision,
  StaffDeviceEventInput,
  StaffEventDecision,
  StaffMonthPage,
} from '@/api/types';
import { minuteAt } from '@/platform/staff/attendance';
import { addDays } from '@/shared/school-time';
import { clock, today } from '../clock';
import {
  aboutStaff,
  attendanceBook,
  auditStaff,
  balancesFor,
  departmentsOf,
  devicesOf,
  eventMember,
  isBrokenDay,
  isOwn,
  leaveDays,
  receiveEvent,
  resultOfDay,
  schoolMinute,
  schoolRefOf,
  staffBy,
  staffRef,
  tellStaff,
} from '../data/staff';
import { askCorrection } from '../data/staff-requests';
import type { StaffCorrectionRow, StaffEventRow, StaffLeaveRow } from '../data/staff-types';
import {
  correctionView,
  countsOf,
  dayRowsFor,
  eventView,
  isParty,
  leaveView,
  monthRowsFor,
  monthView,
  requestsFor,
} from '../data/staff-views';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, queryOf } from '../http';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { change, creation, reading } from './finance-commands';
import { command, correction, monthOf, note, reason, requestStatuses } from './staff-shapes';

export const dayStatuses = [
  'off',
  'scheduled',
  'working',
  'present',
  'late',
  'absent',
  'on_leave',
  'incomplete',
  'not_recorded',
] as const;
const eventStatuses = [
  'accepted',
  'duplicate',
  'conflicting',
  'unknown_employee',
  'unknown_device',
  'wrong_school',
  'invalid_time',
  'clock_difference',
  'dismissed',
] as const;

/** Somebody else decides: neither who asked nor whom it is about. */
const mayDecide = (
  data: Dataset,
  session: Session,
  row: StaffCorrectionRow | StaffLeaveRow,
  body: StaffDecision,
) => {
  if (isParty(data, session, row)) return { fields: { decision: 'self' } };
  if (row.status !== 'pending') return { fields: { decision: 'state' } };
  if (body.decision === 'rejected' && !body.note.trim()) {
    return fieldsProblem({ note: 'required' });
  }
  return null;
};

function decide(
  data: Dataset,
  session: Session,
  row: StaffCorrectionRow | StaffLeaveRow,
  { decision, note: words }: StaffDecision,
) {
  row.status = decision;
  row.version += 1;
  row.decidedById = session.user.id;
  row.decidedAt = clock.now;
  row.decisionNote = words.trim();
}

const decisionShape = { ...command, decision: shape.oneOf(['approved', 'rejected']), note };

const corrections = [
  reading('/hr/attendance/corrections', 'staff_attendance.view', (context, request) => {
    const wrong = filtersOf(request, { status: requestStatuses }, []);
    if (wrong) return wrong;
    const data = context.read();
    const rows = context.empty ? [] : requestsFor(data, data.staffCorrections, queryOf(request));
    const { items, pageInfo } = paginate(rows, request);
    const book = attendanceBook(data);
    return {
      items: items.map((row) => correctionView(data, context.session, row, book)),
      pageInfo,
    };
  }),
  creation<StaffCorrectionForInput, StaffCorrectionRow>({
    path: '/hr/attendance/corrections',
    permission: 'staff_attendance.manage',
    shape: { ...correction, employeeId: shape.id },
    create: ({ context, data, body }) => {
      const member = staffBy(data, body.employeeId);
      return member
        ? askCorrection(data, context.session, member, body)
        : fieldsProblem({ employeeId: 'unknown' });
    },
    find: (data, _context, id) => data.staffCorrections.find((row) => row.id === id),
    view: ({ context, data, row }) => correctionView(data, context.session, row),
  }),
  change<StaffDecision, StaffCorrectionRow>({
    path: '/hr/attendance/corrections/:correctionId/decision',
    permission: 'staff_attendance.decide',
    shape: decisionShape,
    find: (data, _context, { correctionId }) =>
      data.staffCorrections.find((row) => row.id === correctionId),
    refusal: ({ context, data, row, body }) => mayDecide(data, context.session, row, body),
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      const member = staffBy(data, row.memberId)!;
      if (body.decision === 'approved') {
        const book = attendanceBook(data);
        const before = resultOfDay(book.day(member, row.date));
        const after = book.day(member, row.date, row);
        // Whoever approves saw two results. If another punch came since, they saw the wrong ones.
        const moved =
          JSON.stringify(before) !== JSON.stringify(row.before) ||
          JSON.stringify(resultOfDay(after)) !== JSON.stringify(row.after) ||
          isBrokenDay(after);
        if (moved) return conflict('decision', 'day_changed');
      }
      decide(data, context.session, row, body);
      auditStaff(
        data,
        context.session,
        'decided',
        'staff_correction',
        row,
        staffRef(data, member).name,
        {
          changes: [
            { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
            { field: 'date', before: null, after: { en: row.date, bn: row.date } },
          ],
          reason: body.note,
        },
      );
      tellStaff(
        data,
        {
          en: 'Your attendance correction was decided',
          bn: 'আপনার হাজিরা সংশোধনের আবেদনে সিদ্ধান্ত হয়েছে',
        },
        { userId: member.userId },
        'my_attendance',
      );
    },
    view: ({ context, data, row }) => correctionView(data, context.session, row),
  }),
];

const words = shape.words(60, { required: true });

const events = [
  reading('/hr/attendance/events', 'staff_attendance.view', (context, request) => {
    const wrong = filtersOf(request, { status: eventStatuses }, ['date']);
    if (wrong) return wrong;
    const data = context.read();
    const params = queryOf(request);
    const q = params.get('q')?.trim().toLowerCase() ?? '';
    const [status, date] = [params.get('status'), params.get('date')];
    const rows = context.empty
      ? []
      : data.staffEvents
          .filter((row) => {
            if (status && row.status !== status) return false;
            // The day it arrived. The time an event names may be another day, or no time at all.
            if (date && !row.receivedAt.startsWith(date)) return false;
            const member = q ? eventMember(data, row) : undefined;
            return (
              row.employeeRef.toLowerCase().includes(q) ||
              row.eventId.toLowerCase().includes(q) ||
              Boolean(member && aboutStaff(data, member, q))
            );
          })
          .reverse();
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((row) => eventView(data, context.session, row)),
      pageInfo,
      schoolRef: schoolRefOf(data),
      now: clock.now,
      devices: devicesOf(data),
    };
  }),
  // A repeated delivery is exactly what this door is for, so it takes no submission key.
  creation<StaffDeviceEventInput, StaffEventRow>({
    path: '/hr/attendance/events',
    permission: 'staff_attendance.manage',
    shape: {
      eventId: words,
      schoolRef: words,
      deviceId: words,
      employeeRef: words,
      at: words,
      sentAt: words,
      direction: shape.nullable(shape.oneOf(['in', 'out'])),
    },
    create: ({ context, data, body }) => {
      const event = {
        eventId: body.eventId.trim(),
        schoolRef: body.schoolRef.trim(),
        deviceId: body.deviceId.trim(),
        employeeRef: body.employeeRef.trim(),
        at: body.at.trim(),
        sentAt: body.sentAt.trim(),
        direction: body.direction,
      };
      const member = eventMember(data, event);
      if (member && isOwn(context.session, member)) return conflict('employeeRef', 'own_record');
      const row = receiveEvent(data, event);
      const name = member
        ? staffRef(data, member).name
        : { en: event.employeeRef, bn: event.employeeRef };
      auditStaff(data, context.session, 'created', 'staff_event', row, name, {
        reason: 'Simulated for the demonstration',
      });
      return row;
    },
    find: (data, _context, id) => data.staffEvents.find((row) => row.id === id),
    view: ({ context, data, row }) => eventView(data, context.session, row),
  }),
  change<StaffEventDecision, StaffEventRow>({
    path: '/hr/attendance/events/:eventId/decision',
    permission: 'staff_attendance.decide',
    shape: { ...command, decision: shape.oneOf(['accepted', 'dismissed']), note: reason },
    find: (data, _context, { eventId }) => data.staffEvents.find((row) => row.id === eventId),
    refusal: ({ context, data, row, body }) => {
      const member = eventMember(data, row);
      if (member && isOwn(context.session, member)) return { fields: { decision: 'own_record' } };
      if (row.status !== 'clock_difference') return { fields: { decision: 'state' } };
      // The time a device wrote is never adjusted, so a time that has not come cannot count.
      const early = body.decision === 'accepted' && schoolMinute(row.at)! > minuteAt(clock.now);
      return early ? { fields: { decision: 'future' } } : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      row.status = body.decision;
      row.version += 1;
      row.decidedById = context.session.user.id;
      row.decidedAt = clock.now;
      row.decisionNote = body.note.trim();
      const { name } = staffRef(data, eventMember(data, row)!);
      auditStaff(data, context.session, 'decided', 'staff_event', row, name, {
        changes: [
          { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
        ],
        reason: body.note,
      });
    },
    view: ({ context, data, row }) => eventView(data, context.session, row),
  }),
];

const leave = [
  reading('/hr/leave/requests', 'staff_leave.decide', (context, request) => {
    const wrong = filtersOf(request, { status: requestStatuses }, []);
    if (wrong) return wrong;
    const data = context.read();
    const rows = context.empty ? [] : requestsFor(data, data.staffLeaves, queryOf(request));
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => leaveView(data, context.session, row)), pageInfo };
  }),
  change<StaffDecision, StaffLeaveRow>({
    path: '/hr/leave/requests/:leaveId/decision',
    permission: 'staff_leave.decide',
    shape: decisionShape,
    find: (data, _context, { leaveId }) => data.staffLeaves.find((row) => row.id === leaveId),
    refusal: ({ context, data, row, body }) => mayDecide(data, context.session, row, body),
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      const member = staffBy(data, row.memberId)!;
      if (body.decision === 'approved') {
        // The schedule or the calendar may have changed since it was asked for.
        const days = leaveDays(data, row.memberId, row.from, row.to);
        if (days !== row.days) return conflict('decision', 'days_changed');
        const left = balancesFor(data, row.memberId, row.from.slice(0, 4)).find(
          ({ type }) => type.id === row.typeId,
        )?.remainingDays;
        if (typeof left === 'number' && left < 0) return conflict('decision', 'leave_used_up');
      }
      decide(data, context.session, row, body);
      const { name } = staffRef(data, member);
      auditStaff(data, context.session, 'decided', 'staff_leave', row, name, {
        changes: [
          { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
        ],
      });
      tellStaff(
        data,
        { en: 'Your leave request was decided', bn: 'আপনার ছুটির আবেদনে সিদ্ধান্ত হয়েছে' },
        { userId: member.userId },
        'my_leave',
      );
    },
    view: ({ context, data, row }) => leaveView(data, context.session, row),
  }),
];

export const hrAttendanceHandlers = [
  reading(
    '/hr/attendance/daily',
    'staff_attendance.view',
    (context, request): StaffDailyPage | Response => {
      const wrong = filtersOf(request, { status: dayStatuses }, ['date']);
      if (wrong) return wrong;
      const params = queryOf(request);
      const date = params.get('date') ?? today();
      if (date > addDays(today(), 60)) return fieldsProblem({ date: 'future' });
      const data = context.read();
      const everybody = context.empty ? [] : dayRowsFor(data, params, date);
      const status = params.get('status');
      const rows = status ? everybody.filter(({ day }) => day.status === status) : everybody;
      return {
        ...paginate(rows, request),
        date,
        counts: countsOf(everybody),
        departments: departmentsOf(data),
      };
    },
  ),
  reading(
    '/hr/attendance/monthly',
    'staff_attendance.view',
    (context, request): StaffMonthPage | Response => {
      const month = monthOf(request);
      if (month instanceof Response) return month;
      const data = context.read();
      const rows = context.empty ? [] : monthRowsFor(data, queryOf(request), month);
      return { ...paginate(rows, request), month, departments: departmentsOf(data) };
    },
  ),
  reading(
    '/hr/employees/:employeeId/attendance',
    'staff_attendance.view',
    (context, request, { employeeId }) => {
      const data = context.read();
      const member = staffBy(data, employeeId);
      if (!member) return missing();
      const month = monthOf(request);
      return month instanceof Response ? month : monthView(data, context.session, member, month);
    },
  ),
  ...corrections,
  ...events,
  ...leave,
];
