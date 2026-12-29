import type {
  PayrollCommand,
  PayrollDecision,
  PayrollLineReview,
  PayrollPayoutInput,
  PayrollReason,
  PayrollRunInput,
  Permission,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { sumOf } from '@/platform/finance/money';
import { payOf } from '@/platform/staff/payroll';
import { clock, today } from '../clock';
import { balanceOf, nextDocument } from '../data/ledger';
import {
  accrualOf,
  approvalBar,
  candidatesFor,
  isOutdated,
  issuesOf,
  openMonths,
  payableRun,
  payableSummary,
  payableView,
  payoutBar,
  payoutPosting,
  payrollNumber,
  payslipOf,
  postPayroll,
  reversalPosting,
  runSummary,
  runView,
  settledFor,
  standingPayouts,
  totalsOf,
  workOut,
  workOutAgain,
} from '../data/payroll';
import {
  attendanceBook,
  auditStaff,
  historyLine,
  isOwn,
  staffBy,
  staffRef,
  tellStaff,
} from '../data/staff';
import type { PayrollPayoutRow, PayrollRunRow } from '../data/staff-types';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, problem, queryOf, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { amount } from './finance-billing';
import { change, creation, doing, reading } from './finance-commands';
import { command, month, monthOf, note, reason } from './staff-shapes';

/** Some pages serve two offices, for example whoever prepares and whoever approves. */
const either =
  (...permissions: Permission[]) =>
  ({ session }: Context) =>
    permissions.some((permission) => canEverywhere(session, permission))
      ? null
      : problem(403, 'forbidden', `Requires ${permissions.join(' or ')}`);
const readers = either('payroll.prepare', 'payroll.approve');
const payers = either('payroll.disburse', 'payroll.approve');

const guarded = (
  path: string,
  allowed: (context: Context) => Response | null,
  answer: Parameters<typeof reading>[2],
) =>
  reading(
    path,
    null,
    (context, request, params) => allowed(context) ?? answer(context, request, params),
  );

const findRun = (data: Dataset, _context: unknown, { runId }: Record<string, string>) =>
  data.payrollRuns.find((run) => run.id === runId);
const runName = (run: PayrollRunRow) => ({ en: run.reference, bn: run.reference });
const state = { fields: { run: 'state' } };
const isWorking = (run: PayrollRunRow) => run.status === 'draft' || run.status === 'returned';

const works = (run: PayrollRunRow, context: Context) => {
  const { id } = context.session.user;
  if (!run.contributorIds.includes(id)) run.contributorIds.push(id);
};

/** Why these figures cannot go any further now. */
function blocked(data: Dataset, run: PayrollRunRow) {
  if (isOutdated(data, run)) return conflict('run', 'outdated');
  const issues = run.lines.flatMap((line) => issuesOf(data, run.month, line));
  if (issues.some(({ blocking }) => blocking)) return conflict('run', 'blocking_issues');
  return totalsOf(run.lines).expenseMinor > 0 ? null : conflict('run', 'nothing_to_pay');
}

const runs = [
  guarded('/payroll/runs', readers, (context, request) => {
    const wrong = filtersOf(
      request,
      {
        status: [
          'draft',
          'submitted',
          'returned',
          'approved',
          'published',
          'reversed',
          'cancelled',
        ],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : data.payrollRuns)
      .filter((run) => !status || run.status === status)
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((run) => runSummary(data, run)),
      pageInfo,
      nextMonth: openMonths(data)[0] ?? null,
    };
  }),
  reading('/payroll/candidates', 'payroll.prepare', (context, request) => {
    const data = context.read();
    const months = openMonths(data);
    const wanted = monthOf(request, months[0] ?? today().slice(0, 7));
    if (wanted instanceof Response) return wanted;
    return {
      month: wanted,
      months,
      items: candidatesFor(data, wanted).map(({ member, reason: why }) => ({
        employee: staffRef(data, member),
        reason: why,
      })),
    };
  }),
  creation<PayrollRunInput, PayrollRunRow>({
    path: '/payroll/runs',
    permission: 'payroll.prepare',
    shape: {
      month,
      employeeIds: shape.list(shape.id, { most: 500, tooMany: 'too_many', unique: true }),
      submissionKey: shape.submissionKey,
    },
    create: ({ context, data, body }) => {
      if (body.month >= today().slice(0, 7)) return fieldsProblem({ month: 'not_over' });
      if (body.month < '2026-09') return fieldsProblem({ month: 'too_early' });
      if (body.employeeIds.length === 0) return fieldsProblem({ employeeIds: 'nothing_chosen' });
      const candidates = candidatesFor(data, body.month);
      const unknown: Fields = {};
      const closed: Fields = {};
      for (const [index, id] of body.employeeIds.entries()) {
        const found = candidates.find(({ member }) => member.id === id);
        if (!found) unknown[`employeeIds.${index}`] = 'unknown';
        else if (found.reason) closed[`employeeIds.${index}`] = found.reason;
      }
      if (Object.keys(unknown).length > 0) return fieldsProblem(unknown);
      const [first] = Object.entries(closed);
      if (first) return conflict(...first);
      const { session } = context;
      const book = attendanceBook(data);
      const run: PayrollRunRow = {
        ...payrollNumber(data, clock.now),
        version: 1,
        month: body.month,
        status: 'draft',
        lines: candidates
          .filter(({ member }) => body.employeeIds.includes(member.id))
          .map(({ member }) => workOut(data, member.id, body.month, book)),
        contributorIds: [session.user.id],
        preparedById: session.user.id,
        preparedAt: clock.now,
        approvedById: null,
        approvedAt: null,
        publishedAt: null,
        snapshots: [],
        journalId: null,
        history: [historyLine(session, 'created')],
      };
      data.payrollRuns.push(run);
      auditStaff(data, session, 'created', 'payroll', run, runName(run), {
        changes: [{ field: 'month', before: null, after: { en: run.month, bn: run.month } }],
      });
      return run;
    },
    find: (data, _context, id) => data.payrollRuns.find((run) => run.id === id),
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  guarded('/payroll/runs/:runId', readers, (context, _request, params) => {
    const data = context.read();
    const run = findRun(data, context, params);
    return run ? runView(data, context.session, run) : missing();
  }),
  guarded(
    '/payroll/runs/:runId/payslips/:employeeId',
    readers,
    (context, _request, params) =>
      payslipOf(context.read(), params.runId!, params.employeeId!) ?? missing(),
  ),
  change<PayrollCommand, PayrollRunRow>({
    path: '/payroll/runs/:runId/refresh',
    permission: 'payroll.prepare',
    shape: command,
    find: findRun,
    refusal: ({ row }) => (isWorking(row) ? null : state),
    versionOf: (run) => run.version,
    run: ({ context, data, row }) => {
      const book = attendanceBook(data);
      row.lines = row.lines.map((line) => workOutAgain(data, line, row.month, book));
      row.version += 1;
      works(row, context);
      row.history.push(historyLine(context.session, 'refreshed'));
      auditStaff(data, context.session, 'updated', 'payroll', row, runName(row));
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollLineReview, PayrollRunRow>({
    method: 'put',
    path: '/payroll/runs/:runId/lines/:employeeId',
    permission: 'payroll.prepare',
    shape: {
      ...command,
      decisions: shape.list(
        shape.record({
          kind: shape.oneOf(['absence', 'unpaid_leave', 'late_arrivals']),
          decision: shape.oneOf(['applied', 'waived']),
          reason: note,
        }),
        { most: 3, tooMany: 'too_many' },
      ),
      adjustments: shape.list(
        shape.record({
          kind: shape.oneOf(['addition', 'deduction']),
          amountMinor: amount,
          reason,
        }),
        { most: 10, tooMany: 'too_many' },
      ),
    },
    find: (data, context, params) => {
      const run = findRun(data, context, params);
      return run?.lines.some((line) => line.memberId === params.employeeId) ? run : undefined;
    },
    refusal: ({ context, data, row, params }) => {
      if (isOwn(context.session, staffBy(data, params.employeeId)!)) {
        return { fields: { record: 'own_record' } };
      }
      return isWorking(row) ? null : state;
    },
    versionOf: (run) => run.version,
    run: ({ context, data, row, body, params }) => {
      const line = row.lines.find((item) => item.memberId === params.employeeId)!;
      const fields: Fields = {};
      for (const [index, { kind, decision, reason: why }] of body.decisions.entries()) {
        const at = `decisions.${index}`;
        if (!line.attendanceDeductions.some((item) => item.kind === kind)) {
          fields[`${at}.kind`] = 'unknown';
        } else if (body.decisions.findIndex((item) => item.kind === kind) < index) {
          fields[`${at}.kind`] = 'twice';
        }
        if (decision === 'waived' && !why.trim()) fields[`${at}.reason`] = 'required';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const { id: byId } = context.session.user;
      line.attendanceDeductions = line.attendanceDeductions.map((item) => {
        const said = body.decisions.find(({ kind }) => kind === item.kind);
        return {
          ...item,
          decision: said?.decision ?? 'proposed',
          reason: said?.reason.trim() ?? '',
          decidedById: said ? byId : null,
        };
      });
      line.adjustments = body.adjustments.map((item) => {
        const words = item.reason.trim();
        const known = line.adjustments.find(
          (old) =>
            old.kind === item.kind && old.amountMinor === item.amountMinor && old.reason === words,
        );
        return (
          known ?? {
            kind: item.kind,
            amountMinor: item.amountMinor,
            reason: words,
            byId,
            at: clock.now,
          }
        );
      });
      row.version += 1;
      works(row, context);
      row.history.push(historyLine(context.session, 'reviewed', line.employee.employeeId));
      auditStaff(data, context.session, 'updated', 'payroll', row, runName(row));
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollCommand, PayrollRunRow>({
    path: '/payroll/runs/:runId/submission',
    permission: 'payroll.prepare',
    shape: command,
    find: findRun,
    refusal: ({ row }) => (isWorking(row) ? null : state),
    versionOf: (run) => run.version,
    run: ({ context, data, row }) => {
      const no = blocked(data, row);
      if (no) return no;
      row.status = 'submitted';
      row.version += 1;
      works(row, context);
      row.history.push(historyLine(context.session, 'submitted'));
      auditStaff(data, context.session, 'submitted', 'payroll', row, runName(row));
      tellStaff(
        data,
        { en: 'A payroll waits for approval', bn: 'একটি বেতন প্রস্তুতি অনুমোদনের অপেক্ষায়' },
        { permission: 'payroll.approve' },
        'payroll_approvals',
      );
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollDecision, PayrollRunRow>({
    path: '/payroll/runs/:runId/decision',
    permission: 'payroll.approve',
    shape: { ...command, decision: shape.oneOf(['approved', 'returned']), note },
    find: findRun,
    refusal: ({ context, data, row, body }) => {
      const bar = approvalBar(data, context.session, row);
      if (bar) return { fields: { decision: bar } };
      if (row.status !== 'submitted') return state;
      return body.decision === 'returned' && !body.note.trim()
        ? fieldsProblem({ note: 'required' })
        : null;
    },
    versionOf: (run) => run.version,
    run: ({ context, data, row, body }) => {
      const { session } = context;
      if (body.decision === 'approved') {
        const no = blocked(data, row);
        if (no) return no;
        const by = doing(context, clock.now);
        const journal = postPayroll(data, accrualOf(data, row), by);
        if (!journal) return conflict('run', 'posted_differently');
        row.journalId = journal.id;
        // A copy of its own. Whatever happens to attendance or salaries later, this stays.
        row.snapshots.push(
          structuredClone({
            revision: row.snapshots.length + 1,
            at: clock.now,
            lines: row.lines.map((line) => ({ ...line, issues: issuesOf(data, row.month, line) })),
          }),
        );
        row.approvedById = session.user.id;
        row.approvedAt = clock.now;
        tellStaff(
          data,
          { en: 'An approved payroll can be paid out', bn: 'অনুমোদিত একটি বেতন পরিশোধ করা যাবে' },
          { permission: 'payroll.disburse' },
          'finance_salaries',
        );
      }
      row.status = body.decision;
      row.version += 1;
      row.history.push(historyLine(session, body.decision, body.note));
      auditStaff(data, session, 'decided', 'payroll', row, runName(row), {
        changes: [
          { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
        ],
      });
      tellStaff(
        data,
        body.decision === 'approved'
          ? { en: 'The payroll was approved', bn: 'বেতন প্রস্তুতি অনুমোদিত হয়েছে' }
          : {
              en: 'The payroll came back for correction',
              bn: 'বেতন প্রস্তুতি সংশোধনের জন্য ফেরত এসেছে',
            },
        { userId: row.preparedById },
        'hr_payroll',
      );
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollCommand, PayrollRunRow>({
    path: '/payroll/runs/:runId/publication',
    permission: 'payroll.prepare',
    shape: command,
    find: findRun,
    refusal: ({ row }) => (row.status === 'approved' ? null : state),
    versionOf: (run) => run.version,
    run: ({ context, data, row }) => {
      row.status = 'published';
      row.version += 1;
      row.publishedAt = clock.now;
      row.history.push(historyLine(context.session, 'published'));
      auditStaff(data, context.session, 'published', 'payroll', row, runName(row));
      for (const { memberId } of row.lines) {
        tellStaff(
          data,
          { en: 'A new payslip is ready', bn: 'নতুন বেতন বিবরণী প্রস্তুত' },
          { userId: staffBy(data, memberId)!.userId },
          'my_payslips',
        );
      }
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollReason, PayrollRunRow>({
    path: '/payroll/runs/:runId/cancellation',
    permission: 'payroll.prepare',
    shape: { ...command, reason },
    find: findRun,
    refusal: ({ row }) => (isWorking(row) ? null : state),
    versionOf: (run) => run.version,
    run: ({ context, data, row, body }) => {
      row.status = 'cancelled';
      row.version += 1;
      row.history.push(historyLine(context.session, 'cancelled', body.reason));
      auditStaff(data, context.session, 'status_changed', 'payroll', row, runName(row));
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
  change<PayrollReason, PayrollRunRow>({
    path: '/payroll/runs/:runId/reversal',
    permission: 'payroll.approve',
    shape: { ...command, reason },
    find: findRun,
    refusal: ({ context, data, row }) => {
      if (row.status !== 'approved' && row.status !== 'published') return state;
      if (row.approvedById === context.session.user.id) {
        return { fields: { run: 'approved_by_you' } };
      }
      return standingPayouts(data, row.id).length > 0 ? { fields: { run: 'paid_already' } } : null;
    },
    versionOf: (run) => run.version,
    run: ({ context, data, row, body }) => {
      const journal = data.journals.find((item) => item.id === row.journalId)!;
      const by = doing(context, clock.now);
      if (!postPayroll(data, reversalPosting(journal, row.id), by)) {
        return conflict('run', 'posted_differently');
      }
      row.status = 'reversed';
      row.version += 1;
      row.history.push(historyLine(context.session, 'reversed', body.reason));
      auditStaff(data, context.session, 'status_changed', 'payroll', row, runName(row), {
        changes: [{ field: 'status', before: null, after: { en: 'reversed', bn: 'reversed' } }],
      });
      tellStaff(
        data,
        { en: 'An approved payroll was reversed', bn: 'অনুমোদিত একটি বেতন বাতিল করা হয়েছে' },
        { userId: row.preparedById },
        'hr_payroll',
      );
    },
    view: ({ context, data, row }) => runView(data, context.session, row),
  }),
];

/* ------------------------------------------------------------------ Payout */

const payouts = [
  guarded('/payroll/payables', payers, (context, request) => {
    const wrong = filtersOf(request, { settlement: ['unpaid', 'partly_paid', 'paid'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const settlement = queryOf(request).get('settlement');
    const rows = (context.empty ? [] : data.payrollRuns)
      .filter((run) => payableRun(data, run.id))
      .map((run) => payableSummary(data, run))
      .filter((row) => !settlement || row.settlement === settlement)
      .reverse();
    return paginate(rows, request);
  }),
  guarded('/payroll/payables/:runId', payers, (context, _request, { runId }) => {
    const data = context.read();
    const run = payableRun(data, runId);
    return run ? payableView(data, context.session, run) : missing();
  }),
  change<PayrollPayoutInput, PayrollRunRow>({
    path: '/payroll/payables/:runId/settlements',
    permission: 'payroll.disburse',
    shape: {
      ...command,
      moneyAccountId: shape.id,
      on: shape.day,
      reference: shape.words(120, { required: true }),
      lines: shape.list(shape.record({ employeeId: shape.id, amountMinor: amount }), {
        most: 500,
        tooMany: 'too_many',
      }),
    },
    find: (data, _context, { runId }) => payableRun(data, runId),
    refusal: ({ context, row }) => {
      const bar = payoutBar(context.session, row);
      return bar ? { fields: { run: bar } } : null;
    },
    versionOf: (run) => run.version,
    run: ({ context, data, row, body }) => {
      const { session } = context;
      const account = data.ledgerAccounts.find(
        ({ id, money }) => id === body.moneyAccountId && (money === 'cash' || money === 'bank'),
      );
      if (!account) return fieldsProblem({ moneyAccountId: 'unknown' });
      if (!isCalendarDay(body.on) || body.on > today()) return fieldsProblem({ on: 'future' });
      if (body.on < row.approvedAt!.slice(0, 10)) return fieldsProblem({ on: 'before_approval' });
      if (body.lines.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
      const reference = body.reference.trim();
      const known = data.payrollPayouts.some(
        (item) => !item.reversedAt && item.reference.toLowerCase() === reference.toLowerCase(),
      );
      if (known) return fieldsProblem({ reference: 'duplicate' });
      const approved = row.snapshots.at(-1)!.lines;
      for (const [index, { employeeId, amountMinor }] of body.lines.entries()) {
        const at = `lines.${index}`;
        const line = approved.find(({ memberId }) => memberId === employeeId);
        if (!line) return fieldsProblem({ [`${at}.employeeId`]: 'unknown' });
        if (body.lines.findIndex((item) => item.employeeId === employeeId) < index) {
          return fieldsProblem({ [`${at}.employeeId`]: 'twice' });
        }
        if (isOwn(session, staffBy(data, employeeId)!)) {
          return conflict(`${at}.employeeId`, 'own_pay');
        }
        if (amountMinor > payOf(line).netMinor - settledFor(data, row.id, employeeId)) {
          return conflict(`${at}.amountMinor`, 'more_than_outstanding');
        }
      }
      const total = sumOf(body.lines, (line) => line.amountMinor);
      if (total > balanceOf(data, account.id)) {
        return conflict('moneyAccountId', 'not_enough_money');
      }
      const payout: PayrollPayoutRow = {
        ...nextDocument(data, 'PYO', clock.now),
        version: 1,
        runId: row.id,
        on: body.on,
        moneyAccountId: account.id,
        reference,
        lines: body.lines.map(({ employeeId, amountMinor }) => ({
          memberId: employeeId,
          amountMinor,
        })),
        byId: session.user.id,
        at: clock.now,
        journalId: '',
        reversedById: null,
        reversedAt: null,
        reversalReason: '',
      };
      const journal = postPayroll(
        data,
        payoutPosting(data, row, payout),
        doing(context, clock.now),
      );
      if (!journal) return conflict('run', 'posted_differently');
      payout.journalId = journal.id;
      data.payrollPayouts.push(payout);
      row.version += 1;
      row.history.push(historyLine(session, 'settled', payout.number));
      const name = { en: payout.number, bn: payout.number };
      auditStaff(data, session, 'created', 'payroll_settlement', payout, name);
      if (row.status === 'published') {
        for (const { memberId } of payout.lines) {
          tellStaff(
            data,
            {
              en: 'A payment of your salary was recorded',
              bn: 'আপনার বেতন পরিশোধের তথ্য লেখা হয়েছে',
            },
            { userId: staffBy(data, memberId)!.userId },
            'my_payslips',
          );
        }
      }
    },
    view: ({ context, data, row }) => payableView(data, context.session, row),
  }),
  change<PayrollReason, PayrollPayoutRow>({
    path: '/payroll/settlements/:settlementId/reversal',
    permission: 'payroll.approve',
    shape: { ...command, reason },
    find: (data, _context, { settlementId }) =>
      data.payrollPayouts.find((row) => row.id === settlementId),
    refusal: ({ context, row }) => {
      if (row.reversedAt) return { fields: { run: 'state' } };
      return row.byId === context.session.user.id ? { fields: { run: 'paid_by_you' } } : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, row, body }) => {
      const { session } = context;
      const journal = data.journals.find((item) => item.id === row.journalId)!;
      if (!postPayroll(data, reversalPosting(journal, row.id), doing(context, clock.now))) {
        return conflict('run', 'posted_differently');
      }
      row.version += 1;
      row.reversedById = session.user.id;
      row.reversedAt = clock.now;
      row.reversalReason = body.reason.trim();
      const run = data.payrollRuns.find(({ id }) => id === row.runId)!;
      run.version += 1;
      run.history.push(historyLine(session, 'reversed', row.number));
      const name = { en: row.number, bn: row.number };
      auditStaff(data, session, 'status_changed', 'payroll_settlement', row, name, {
        changes: [{ field: 'status', before: null, after: { en: 'reversed', bn: 'reversed' } }],
      });
    },
    view: ({ context, data, row }) =>
      payableView(data, context.session, payableRun(data, row.runId)!),
  }),
];

export const payrollHandlers = [...runs, ...payouts];
