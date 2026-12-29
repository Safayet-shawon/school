import type {
  PayAmount,
  PayrollIssue,
  PayrollLine,
  PayrollPayable,
  PayrollPayableSummary,
  PayrollPayout,
  PayrollRun,
  PayrollRunSummary,
  Payslip,
  PayslipSummary,
  SalaryRevision,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { boundaryAccounts, type LedgerPosting } from '@/platform/finance/ledger-boundary';
import { sumOf } from '@/platform/finance/money';
import { payOf, settlementOf, suggestedDeductions } from '@/platform/staff/payroll';
import { today } from '../clock';
import type { JournalRow } from './finance-types';
import { accountOf, balanceOf, credit, debit, nextDocument, postFromOutside } from './ledger';
import { actorName } from './names';
import {
  attendanceBook,
  employmentOf,
  historyView,
  isOwn,
  lastDayOf,
  refById,
  rulesFor,
  schoolMinute,
  staffBy,
  staffOf,
  staffRef,
  type AttendanceBook,
} from './staff';
import type { PayrollLineRow, PayrollPayoutRow, PayrollRunRow, SalaryRow } from './staff-types';
import type { Dataset } from './types';
import { momentOf } from '@/platform/staff/attendance';

/* ----------------------------------------------------------------- Salary */

/** The salary in force for a month. Written later wins, so nothing is ever edited. */
export const salaryFor = (data: Dataset, memberId: string, month: string) =>
  data.salaries.filter((row) => row.memberId === memberId && row.month <= month).at(-1);

function salaryLines(data: Dataset, row: SalaryRow) {
  return row.lines.map(({ componentId, amountMinor }) => {
    const { id, name, kind } = data.payComponents.find((item) => item.id === componentId)!;
    return { component: { id, name }, kind, amountMinor };
  });
}

export function salaryView(data: Dataset, row: SalaryRow): SalaryRevision {
  const lines = salaryLines(data, row);
  const side = (kind: string) =>
    sumOf(
      lines.filter((line) => line.kind === kind),
      (line) => line.amountMinor,
    );
  const grossMinor = row.baseMinor + side('allowance');
  const deductionMinor = side('deduction');
  return {
    id: row.id,
    month: row.month,
    baseMinor: row.baseMinor,
    lines,
    grossMinor,
    deductionMinor,
    netMinor: grossMinor - deductionMinor,
    reason: row.reason,
    setBy: actorName(data, row.byId),
    setAt: row.at,
  };
}

const standing: ReadonlySet<PayrollRunRow['status']> = new Set([
  'draft',
  'submitted',
  'returned',
  'approved',
  'published',
]);
const frozen: ReadonlySet<PayrollRunRow['status']> = new Set(['approved', 'published', 'reversed']);
export const isFrozen = (run: PayrollRunRow) => frozen.has(run.status);

/** The payroll a person already is in. One month has one for each person, and never two. */
export const runOf = (data: Dataset, memberId: string, month: string) =>
  data.payrollRuns.find(
    (run) =>
      run.month === month &&
      standing.has(run.status) &&
      run.lines.some((line) => line.memberId === memberId),
  );

export const nextMonth = (month: string, by = 1) => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
};

/** A salary cannot change for a month that is already approved, or before the last change. */
export function earliestSalaryMonth(data: Dataset, memberId: string) {
  const paid = data.payrollRuns
    .filter(
      (run) =>
        ['submitted', 'approved', 'published'].includes(run.status) &&
        run.lines.some((line) => line.memberId === memberId),
    )
    .map((run) => nextMonth(run.month));
  const last = data.salaries.filter((row) => row.memberId === memberId).at(-1);
  const joined = employmentOf(data, memberId)?.joinedOn?.slice(0, 7);
  return [joined ?? '2026-09', '2026-09', last?.month ?? '', ...paid].sort().at(-1)!;
}

/* -------------------------------------------------------------- Preparing */

/** Months that are over and can still get a payroll, the oldest first. */
export function openMonths(data: Dataset) {
  const months: string[] = [];
  for (let month = '2026-09'; month < today().slice(0, 7); month = nextMonth(month)) {
    if (candidatesFor(data, month).some(({ reason }) => reason === null)) months.push(month);
  }
  return months;
}

export function candidatesFor(data: Dataset, month: string) {
  return staffOf(data).map((member) => {
    const employment = employmentOf(data, member.id);
    const reason = !employment?.joinedOn
      ? ('details_missing' as const)
      : employment.joinedOn > lastDayOf(month)
        ? ('not_yet_joined' as const)
        : employment.endedOn && employment.endedOn < `${month}-01`
          ? ('ended' as const)
          : runOf(data, member.id, month)
            ? ('in_other_run' as const)
            : !salaryFor(data, member.id, month)
              ? ('no_salary' as const)
              : null;
    return { member, reason };
  });
}

/** One line, worked out from the records as they are now. Nothing is deducted yet. */
export function workOut(
  data: Dataset,
  memberId: string,
  month: string,
  book: AttendanceBook = attendanceBook(data),
): PayrollLineRow {
  const member = staffBy(data, memberId)!;
  const salary = salaryFor(data, memberId, month);
  const lines = salary ? salaryLines(data, salary) : [];
  const amounts = (kind: string): PayAmount[] =>
    lines
      .filter((line) => line.kind === kind)
      .map(({ component, amountMinor }) => ({ name: component.name, amountMinor }));
  const baseMinor = salary?.baseMinor ?? 0;
  const attendance = book.month(member, month).summary;
  return {
    memberId,
    employee: staffRef(data, member),
    baseMinor,
    allowances: amounts('allowance'),
    withheld: amounts('deduction'),
    attendanceDeductions: suggestedDeductions(
      baseMinor,
      attendance,
      rulesFor(data, lastDayOf(month)),
    ).map((row) => ({ ...row, decision: 'proposed' as const, reason: '', decidedById: null })),
    adjustments: [],
    attendance,
  };
}

/** Works a line out again. What HR decided stays, as long as it is about the same deduction. */
export function workOutAgain(
  data: Dataset,
  line: PayrollLineRow,
  month: string,
  book: AttendanceBook,
): PayrollLineRow {
  const fresh = workOut(data, line.memberId, month, book);
  return {
    ...fresh,
    adjustments: line.adjustments,
    attendanceDeductions: fresh.attendanceDeductions.map(
      (row) =>
        line.attendanceDeductions.find(
          (old) =>
            old.kind === row.kind && old.days === row.days && old.amountMinor === row.amountMinor,
        ) ?? row,
    ),
  };
}

const facts = (line: PayrollLineRow) =>
  JSON.stringify([
    line.baseMinor,
    line.allowances,
    line.withheld,
    line.attendance,
    line.attendanceDeductions.map(({ kind, days, divisor, amountMinor }) => [
      kind,
      days,
      divisor,
      amountMinor,
    ]),
  ]);

export const isOutdated = (data: Dataset, run: PayrollRunRow, book = attendanceBook(data)) =>
  !isFrozen(run) &&
  run.status !== 'cancelled' &&
  run.lines.some((line) => facts(line) !== facts(workOut(data, line.memberId, run.month, book)));

export function issuesOf(data: Dataset, month: string, line: PayrollLineRow): PayrollIssue[] {
  const from = `${month}-01`;
  const to = lastDayOf(month);
  const { memberId } = line;
  const member = staffBy(data, memberId)!;
  const employment = employmentOf(data, memberId);
  const found: [PayrollIssue['code'], boolean, boolean][] = [
    ['no_salary', true, line.baseMinor === 0],
    ['net_below_zero', true, payOf(line).netMinor < 0],
    [
      'deduction_undecided',
      true,
      line.attendanceDeductions.some(({ decision }) => decision === 'proposed'),
    ],
    [
      'correction_waiting',
      true,
      data.staffCorrections.some(
        (row) =>
          row.memberId === memberId && row.status === 'pending' && row.date.startsWith(month),
      ),
    ],
    [
      'leave_waiting',
      true,
      data.staffLeaves.some(
        (row) =>
          row.memberId === memberId && row.status === 'pending' && row.from <= to && row.to >= from,
      ),
    ],
    [
      'clock_event_waiting',
      true,
      data.staffEvents.some(
        (row) =>
          row.status === 'clock_difference' &&
          row.employeeRef === member.institutionalId &&
          momentOf(schoolMinute(row.at)!).startsWith(month),
      ),
    ],
    ['incomplete_days', false, line.attendance.incompleteDays > 0],
    [
      'part_month',
      false,
      (employment?.joinedOn ?? '') > from || (employment?.endedOn ?? '9999') < to,
    ],
  ];
  return found.filter(([, , is]) => is).map(([code, blocking]) => ({ code, blocking }));
}

/* ------------------------------------------------------------------ Views */

/** The approved copy once there is one, and the working lines before. */
const linesOf = (data: Dataset, run: PayrollRunRow) =>
  isFrozen(run)
    ? run.snapshots.at(-1)!.lines
    : run.lines.map((line) => ({ ...line, issues: issuesOf(data, run.month, line) }));

export const standingPayouts = (data: Dataset, runId: string) =>
  data.payrollPayouts.filter((row) => row.runId === runId && !row.reversedAt);

export const settledFor = (data: Dataset, runId: string, memberId?: string) =>
  sumOf(standingPayouts(data, runId), (row) =>
    sumOf(
      row.lines.filter((line) => !memberId || line.memberId === memberId),
      (line) => line.amountMinor,
    ),
  );

export const totalsOf = (lines: readonly PayrollLineRow[]) => {
  const sums = lines.map(payOf);
  return {
    grossMinor: sumOf(sums, (row) => row.grossMinor),
    deductionMinor: sumOf(sums, (row) => row.deductionMinor),
    withheldMinor: sumOf(sums, (row) => row.withheldMinor),
    expenseMinor: sumOf(sums, (row) => row.expenseMinor),
    netMinor: sumOf(sums, (row) => row.netMinor),
  };
};

const isPayable = (run: PayrollRunRow) => run.status === 'approved' || run.status === 'published';

export function runSummary(data: Dataset, run: PayrollRunRow): PayrollRunSummary {
  const { grossMinor, deductionMinor, netMinor } = totalsOf(linesOf(data, run));
  const settledMinor = settledFor(data, run.id);
  return {
    id: run.id,
    version: run.version,
    reference: run.reference,
    month: run.month,
    status: run.status,
    employees: run.lines.length,
    grossMinor,
    deductionMinor,
    netMinor,
    settledMinor,
    settlement: isPayable(run) ? settlementOf(netMinor, settledMinor) : null,
    preparedBy: actorName(data, run.preparedById),
    preparedAt: run.preparedAt,
  };
}

function lineView(
  data: Dataset,
  session: Session,
  { memberId, issues, ...line }: PayrollLineRow & { issues: PayrollIssue[] },
): PayrollLine {
  const { grossMinor, deductionMinor, netMinor } = payOf(line);
  return {
    ...line,
    attendanceDeductions: line.attendanceDeductions.map(({ decidedById, ...row }) => ({
      ...row,
      baseMinor: line.baseMinor,
      decidedBy: decidedById ? actorName(data, decidedById) : null,
    })),
    adjustments: line.adjustments.map(({ byId, ...row }) => ({
      ...row,
      by: actorName(data, byId),
    })),
    grossMinor,
    deductionMinor,
    netMinor,
    issues,
    own: isOwn(session, staffBy(data, memberId)!),
  };
}

/** Why this person may not be the one who approves, or null. */
export function approvalBar(data: Dataset, session: Session, run: PayrollRunRow) {
  if (run.contributorIds.includes(session.user.id)) return 'contributed' as const;
  // The own pay as it was agreed is fine. Anything decided for this month needs somebody else.
  const own = run.lines.find((line) => isOwn(session, staffBy(data, line.memberId)!));
  const changed =
    own &&
    (own.adjustments.length > 0 ||
      own.attendanceDeductions.some(({ decision }) => decision === 'waived'));
  return changed ? ('own_pay_changed' as const) : null;
}

export function runView(data: Dataset, session: Session, run: PayrollRunRow): PayrollRun {
  const lines = linesOf(data, run);
  const outdated = isOutdated(data, run);
  const holds = (permission: Parameters<typeof canEverywhere>[1]) =>
    canEverywhere(session, permission);
  const working = run.status === 'draft' || run.status === 'returned';
  const blocked =
    outdated || lines.some(({ issues }) => issues.some((issue) => issue.blocking)) || !lines.length;
  const reversing = run.status === 'approved' || run.status === 'published';
  const bar =
    run.status === 'submitted'
      ? approvalBar(data, session, run)
      : reversing && run.approvedById === session.user.id
        ? ('approved_by_you' as const)
        : null;
  return {
    ...runSummary(data, run),
    lines: lines.map((line) => lineView(data, session, line)),
    withheldMinor: totalsOf(lines).withheldMinor,
    outdated,
    revision: run.snapshots.length,
    journalNumber: data.journals.find((row) => row.id === run.journalId)?.number ?? null,
    history: historyView(data, run.history),
    waitsFor: bar,
    may: {
      edit: working && holds('payroll.prepare'),
      submit: working && holds('payroll.prepare') && !blocked,
      decide: run.status === 'submitted' && holds('payroll.approve') && !bar,
      publish: run.status === 'approved' && holds('payroll.prepare'),
      reverse:
        reversing && holds('payroll.approve') && !bar && standingPayouts(data, run.id).length === 0,
      cancel: working && holds('payroll.prepare'),
    },
  };
}

export function payableSummary(data: Dataset, run: PayrollRunRow): PayrollPayableSummary {
  const { netMinor, settledMinor, employees, reference, month, version } = runSummary(data, run);
  return {
    runId: run.id,
    version,
    reference,
    month,
    approvedAt: run.approvedAt!,
    employees,
    netMinor,
    settledMinor,
    outstandingMinor: netMinor - settledMinor,
    settlement: settlementOf(netMinor, settledMinor),
    published: run.status === 'published',
  };
}

export function payoutBar(session: Session, run: PayrollRunRow) {
  if (run.contributorIds.includes(session.user.id)) return 'contributed' as const;
  return run.approvedById === session.user.id ? ('approved_by_you' as const) : null;
}

const payoutView = (data: Dataset, session: Session, row: PayrollPayoutRow): PayrollPayout => {
  const { id, name } = data.ledgerAccounts.find((item) => item.id === row.moneyAccountId)!;
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    on: row.on,
    reference: row.reference,
    account: { id, name },
    totalMinor: sumOf(row.lines, (line) => line.amountMinor),
    lines: row.lines.map(({ memberId, amountMinor }) => ({
      employee: refById(data, memberId),
      amountMinor,
    })),
    paidBy: actorName(data, row.byId),
    paidAt: row.at,
    journalNumber: data.journals.find((item) => item.id === row.journalId)!.number,
    reversedBy: row.reversedById ? actorName(data, row.reversedById) : null,
    reversedAt: row.reversedAt,
    reversalReason: row.reversalReason,
    may: {
      reverse:
        !row.reversedAt &&
        row.byId !== session.user.id &&
        canEverywhere(session, 'payroll.approve'),
    },
  };
};

/** What the office that pays needs: whom, and how much. Never how the amount came about. */
export function payableView(data: Dataset, session: Session, run: PayrollRunRow): PayrollPayable {
  const summary = payableSummary(data, run);
  const bar = payoutBar(session, run);
  return {
    ...summary,
    lines: linesOf(data, run).map((line) => {
      const { netMinor } = payOf(line);
      const settledMinor = settledFor(data, run.id, line.memberId);
      return {
        employee: line.employee,
        netMinor,
        settledMinor,
        outstandingMinor: netMinor - settledMinor,
        own: isOwn(session, staffBy(data, line.memberId)!),
      };
    }),
    payouts: data.payrollPayouts
      .filter((row) => row.runId === run.id)
      .map((row) => payoutView(data, session, row))
      .reverse(),
    accounts: data.ledgerAccounts
      .filter((row) => row.money === 'cash' || row.money === 'bank')
      .map(({ id, code, name }) => ({ id, code, name, balanceMinor: balanceOf(data, id) })),
    journalNumber: data.journals.find((row) => row.id === run.journalId)!.number,
    waitsFor: bar,
    may: {
      settle: canEverywhere(session, 'payroll.disburse') && !bar && summary.outstandingMinor > 0,
    },
  };
}

export const payableRun = (data: Dataset, runId: string | undefined) =>
  data.payrollRuns.find((run) => run.id === runId && isPayable(run));

/* --------------------------------------------------------------- Payslips */

/** Only from a published payroll, and only from its approved copy. */
export function payslipOf(data: Dataset, runId: string, memberId: string): Payslip | undefined {
  const run = data.payrollRuns.find((row) => row.id === runId && row.status === 'published');
  const line = run?.snapshots.at(-1)!.lines.find((row) => row.memberId === memberId);
  if (!run || !line) return undefined;
  const { grossMinor, deductionMinor, netMinor } = payOf(line);
  const adjusted = (kind: 'addition' | 'deduction'): PayAmount[] =>
    line.adjustments
      .filter((row) => row.kind === kind)
      .map(({ reason, amountMinor }) => ({ name: { en: reason, bn: reason }, amountMinor }));
  const settledMinor = settledFor(data, runId, memberId);
  return {
    runId,
    reference: run.reference,
    month: run.month,
    publishedAt: run.publishedAt!,
    employee: line.employee,
    baseMinor: line.baseMinor,
    allowances: line.allowances,
    additions: adjusted('addition'),
    deductions: [
      ...line.withheld,
      ...line.attendanceDeductions
        .filter(({ decision }) => decision === 'applied')
        .map(({ kind, days, amountMinor }) => ({ name: deductionName(kind, days), amountMinor })),
      ...adjusted('deduction'),
    ],
    grossMinor,
    deductionMinor,
    netMinor,
    attendance: line.attendance,
    settledMinor,
    settlement: settlementOf(netMinor, settledMinor),
    payments: standingPayouts(data, runId).flatMap(({ reference, on, lines }) =>
      lines
        .filter((row) => row.memberId === memberId)
        .map(({ amountMinor }) => ({ reference, on, amountMinor })),
    ),
  };
}

const bangla = (value: number) =>
  String(value).replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);

function deductionName(
  kind: PayrollLineRow['attendanceDeductions'][number]['kind'],
  days: number,
): PayAmount['name'] {
  const names = {
    absence: { en: 'Absence', bn: 'অনুপস্থিতি' },
    unpaid_leave: { en: 'Unpaid leave', bn: 'অবৈতনিক ছুটি' },
    late_arrivals: { en: 'Late arrivals', bn: 'দেরিতে আসা' },
  }[kind];
  return {
    en: `${names.en}, ${days} ${days === 1 ? 'day' : 'days'}`,
    bn: `${names.bn}, ${bangla(days)} দিন`,
  };
}

export const payslipsOf = (data: Dataset, memberId: string): PayslipSummary[] =>
  data.payrollRuns
    .flatMap((run) => payslipOf(data, run.id, memberId) ?? [])
    .map(({ runId, reference, month, publishedAt, netMinor, settlement }) => ({
      runId,
      reference,
      month,
      publishedAt,
      netMinor,
      settlement,
    }))
    .sort((a, b) => b.month.localeCompare(a.month));

/* ----------------------------------------------------------------- Ledger */

export const postingId = {
  accrual: (runId: string) => `payroll:${runId}:accrual`,
  payout: (payoutId: string) => `payroll:${payoutId}:payout`,
  reversal: (id: string) => `payroll:${id}:reversal`,
};

type Posting = Omit<LedgerPosting, 'source'>;
type By = { at: string; byId: string };

/** "PRL-2026-00001", from the same counters as every other document of the office. */
export function payrollNumber(data: Dataset, moment: string) {
  const { id, number } = nextDocument(data, 'PRL', moment);
  return { id, reference: number };
}

/** One amount for each account, so two ways of writing the same posting compare as equal. */
const sidesOf = (lines: Posting['lines']) => {
  const sides = new Map<string, number>();
  for (const { accountId, debitMinor, creditMinor } of lines) {
    for (const [side, amount] of [
      ['debit', debitMinor],
      ['credit', creditMinor],
    ] as const) {
      const key = `${accountId} ${side}`;
      if (amount > 0) sides.set(key, (sides.get(key) ?? 0) + amount);
    }
  }
  return JSON.stringify([...sides].sort(([a], [b]) => a.localeCompare(b)));
};

/**
 * Hands a posting to the ledger of Phase 08. The same posting twice is one entry. A stage that is
 * already in the ledger with other content is refused with null: it is never silently accepted.
 */
export function postPayroll(data: Dataset, posting: Posting, by: By): JournalRow | null {
  const known = data.journals.find(
    (row) => row.source === 'payroll' && row.sourceId === posting.sourceId,
  );
  if (known && (known.on !== posting.on || sidesOf(known.lines) !== sidesOf(posting.lines))) {
    return null;
  }
  return postFromOutside(data, { source: 'payroll', ...posting }, by);
}

const monthName = (month: string) => {
  const at = new Date(`${month}-01T00:00:00Z`);
  const name = (locale: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(at);
  return { en: name('en-GB'), bn: name('bn-BD') };
};

/** The month's cost against what is owed to staff and what was kept back for others. */
export function accrualOf(data: Dataset, run: PayrollRunRow): Posting {
  const { expenseMinor, netMinor, withheldMinor } = totalsOf(run.lines);
  const account = (code: string) => accountOf(data, code).id;
  const month = monthName(run.month);
  return {
    sourceId: postingId.accrual(run.id),
    on: lastDayOf(run.month),
    narration: {
      en: `Salaries of ${month.en}, ${run.reference}`,
      bn: `${month.bn}-এর বেতন, ${run.reference}`,
    },
    lines: [
      debit(account(boundaryAccounts.salaryExpense), expenseMinor),
      credit(account(boundaryAccounts.salariesPayable), netMinor),
      credit(account(boundaryAccounts.payrollDeductionsPayable), withheldMinor),
    ].filter((line) => line.debitMinor + line.creditMinor > 0),
  };
}

export function payoutPosting(data: Dataset, run: PayrollRunRow, row: PayrollPayoutRow): Posting {
  const total = sumOf(row.lines, (line) => line.amountMinor);
  const month = monthName(run.month);
  return {
    sourceId: postingId.payout(row.id),
    on: row.on,
    narration: {
      en: `Salaries paid for ${month.en}, ${row.number}`,
      bn: `${month.bn}-এর বেতন পরিশোধ, ${row.number}`,
    },
    lines: [
      debit(accountOf(data, boundaryAccounts.salariesPayable).id, total),
      credit(row.moneyAccountId, total),
    ],
  };
}

/** A second entry with both sides exchanged. The first one stays as it is. */
export const reversalPosting = (journal: JournalRow, id: string): Posting => ({
  sourceId: postingId.reversal(id),
  on: today(),
  narration: {
    en: `Reversal of ${journal.number}: ${journal.narration.en}`,
    bn: `${journal.number}-এর বিপরীত দাখিলা: ${journal.narration.bn}`,
  },
  lines: journal.lines.map(({ accountId, debitMinor, creditMinor }) => ({
    accountId,
    debitMinor: creditMinor,
    creditMinor: debitMinor,
  })),
});
