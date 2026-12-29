import type {
  StaffCancellation,
  StaffCorrectionInput,
  StaffLeaveInput,
  StaffTaskProgress,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { today } from '../clock';
import { payslipOf, payslipsOf } from '../data/payroll';
import { auditStaff, balancesFor, isOwn, ownStaff, staffBy, staffRef } from '../data/staff';
import { askCorrection, askLeave, canMoveTask, moveTask } from '../data/staff-requests';
import type { StaffCorrectionRow, StaffLeaveRow, StaffTaskRow } from '../data/staff-types';
import {
  correctionView,
  homeView,
  leaveCanEnd,
  leaveView,
  monthView,
  taskView,
} from '../data/staff-views';
import type { Dataset } from '../data/types';
import { missing, paginate, problem, type Context } from '../http';
import * as shape from '../rules/shape';
import { change, creation, reading } from './finance-commands';
import { command, correction, monthOf, note, reason, taskProgress } from './staff-shapes';

/**
 * What somebody who works here may see and do about themselves. Every path answers from the
 * record of the reader: no request names an employee, so there is none to exchange.
 */
const allowed = ({ session }: Context) =>
  can(session, 'staff.self') ? null : problem(403, 'forbidden', 'Requires staff.self');

const own = (
  path: string,
  answer: (work: {
    context: Context;
    request: Request;
    data: Dataset;
    member: Dataset['members'][number];
    params: Record<string, string>;
  }) => object | Response,
) =>
  reading(path, null, (context, request, params) => {
    const no = allowed(context);
    if (no) return no;
    const data = context.read();
    const member = ownStaff(data, context.session);
    return member ? answer({ context, request, data, member, params }) : missing();
  });

const mine = <T extends { memberId: string }>(
  data: Dataset,
  context: Context,
  row: T | undefined,
): T | undefined => (row && isOwn(context.session, staffBy(data, row.memberId)!) ? row : undefined);

const cancellation = { ...command, reason: note };

function cancel(
  data: Dataset,
  context: Context,
  row: StaffCorrectionRow | StaffLeaveRow,
  resource: 'staff_correction' | 'staff_leave',
  words: string,
) {
  row.status = 'cancelled';
  row.version += 1;
  if (words.trim()) row.decisionNote = words.trim();
  const { name } = staffRef(data, staffBy(data, row.memberId)!);
  auditStaff(data, context.session, 'status_changed', resource, row, name, {
    changes: [{ field: 'status', before: null, after: { en: 'cancelled', bn: 'cancelled' } }],
  });
}

export const myStaffHandlers = [
  own('/me/staff', ({ context, data, member }) => homeView(data, context.session, member)),
  own('/me/staff/attendance', ({ context, request, data, member }) => {
    const month = monthOf(request);
    return month instanceof Response ? month : monthView(data, context.session, member, month);
  }),
  own('/me/staff/corrections', ({ context, request, data, member }) => {
    const rows = data.staffCorrections.filter((row) => row.memberId === member.id).reverse();
    const { items, pageInfo } = paginate(context.empty ? [] : rows, request);
    return { items: items.map((row) => correctionView(data, context.session, row)), pageInfo };
  }),
  creation<StaffCorrectionInput, StaffCorrectionRow>({
    path: '/me/staff/corrections',
    permission: null,
    allowed,
    shape: correction,
    create: ({ context, data, body }) => {
      const member = ownStaff(data, context.session);
      return member ? askCorrection(data, context.session, member, body) : missing();
    },
    find: (data, context, id) =>
      mine(
        data,
        context,
        data.staffCorrections.find((row) => row.id === id),
      ),
    view: ({ context, data, row }) => correctionView(data, context.session, row),
  }),
  change<StaffCancellation, StaffCorrectionRow>({
    path: '/me/staff/corrections/:correctionId/cancellation',
    permission: null,
    allowed,
    shape: cancellation,
    find: (data, context, { correctionId }) =>
      mine(
        data,
        context,
        data.staffCorrections.find((row) => row.id === correctionId),
      ),
    refusal: ({ row }) => (row.status === 'pending' ? null : { fields: { status: 'state' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) =>
      cancel(data, context, row, 'staff_correction', body.reason),
    view: ({ context, data, row }) => correctionView(data, context.session, row),
  }),

  own('/me/staff/leave', ({ context, data, member }) => {
    const year = today().slice(0, 4);
    return {
      year,
      balances: balancesFor(data, member.id, year),
      items: (context.empty ? [] : data.staffLeaves)
        .filter((row) => row.memberId === member.id)
        .map((row) => leaveView(data, context.session, row))
        .sort((a, b) => b.from.localeCompare(a.from)),
    };
  }),
  creation<StaffLeaveInput, StaffLeaveRow>({
    path: '/me/staff/leave',
    permission: null,
    allowed,
    shape: {
      typeId: shape.id,
      from: shape.day,
      to: shape.day,
      reason,
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      const member = ownStaff(data, context.session);
      return member ? askLeave(data, context.session, member, body) : missing();
    },
    find: (data, context, id) =>
      mine(
        data,
        context,
        data.staffLeaves.find((row) => row.id === id),
      ),
    view: ({ context, data, row }) => leaveView(data, context.session, row),
  }),
  change<StaffCancellation, StaffLeaveRow>({
    path: '/me/staff/leave/:leaveId/cancellation',
    permission: null,
    allowed,
    shape: cancellation,
    find: (data, context, { leaveId }) =>
      mine(
        data,
        context,
        data.staffLeaves.find((row) => row.id === leaveId),
      ),
    refusal: ({ row }) =>
      leaveCanEnd(row)
        ? null
        : { fields: { status: row.status === 'approved' ? 'already_begun' : 'state' } },
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => cancel(data, context, row, 'staff_leave', body.reason),
    view: ({ context, data, row }) => leaveView(data, context.session, row),
  }),

  own('/me/staff/tasks', ({ context, request, data, member }) => {
    const rows = data.staffTasks.filter((row) => row.memberId === member.id).reverse();
    const { items, pageInfo } = paginate(context.empty ? [] : rows, request);
    return { items: items.map((row) => taskView(data, context.session, row)), pageInfo };
  }),
  change<StaffTaskProgress, StaffTaskRow>({
    path: '/me/staff/tasks/:taskId/status',
    permission: null,
    allowed,
    shape: taskProgress,
    find: (data, context, { taskId }) =>
      mine(
        data,
        context,
        data.staffTasks.find((row) => row.id === taskId),
      ),
    refusal: ({ row, body }) =>
      canMoveTask(row, 'own', body.status) ? null : { fields: { status: 'state' } },
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => moveTask(data, context.session, row, body),
    view: ({ context, data, row }) => taskView(data, context.session, row),
  }),

  own('/me/staff/payslips', ({ context, data, member }) => ({
    items: context.empty ? [] : payslipsOf(data, member.id),
  })),
  // Somebody else's payslip, an unpublished one and an invented ID all get the same answer.
  own(
    '/me/staff/payslips/:runId',
    ({ data, member, params }) => payslipOf(data, params.runId!, member.id) ?? missing(),
  ),
];
