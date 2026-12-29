import { expect } from 'vitest';
import type {
  Employee,
  PayrollPayable,
  PayrollRun,
  StaffAttendanceMonth,
  StaffDay,
} from '@/api/types';
import type { Caller } from './mock-api';
import { get, post, put } from './phase-03';
import { key, ok, records } from './phase-08';

export { changesNothing, key, ok, records } from './phase-08';

/** HR officer: prepares everything and approves no payroll. */
export const anis = { account: 'usr_anis' };
/** School administrator, who also holds the role of HR. */
export const farhana = { account: 'usr_farhana' };
/** Principal: approves. */
export const mahbub = { account: 'usr_mahbub' };
/** Accounts officer: pays, and sees net amounts only. */
export const jahangir = { account: 'usr_jahangir' };
export const nasrin = { account: 'usr_nasrin' };
export const golam = { account: 'usr_golam' };
export const habibur = { account: 'usr_habibur' };
export const sadia = { account: 'usr_sadia' };
export const roksana = { account: 'usr_roksana' };

export const staffId = (person: string, slug = 'rajarbag') => `mbr_${slug}_${person}`;
export const employeeOf = (person: string, caller: Caller = anis): Promise<Employee> =>
  ok(get(`/hr/employees/${staffId(person)}`, caller));
export const monthOf = (person: string, month: string): Promise<StaffAttendanceMonth> =>
  ok(get(`/hr/employees/${staffId(person)}/attendance?month=${month}`, anis));
export const dayOf = async (person: string, date: string): Promise<StaffDay> =>
  (await monthOf(person, date.slice(0, 7))).days.find((day) => day.date === date)!;

export const step = (path: string, version: number, more: object = {}, caller: Caller = anis) =>
  post(path, { version, submissionKey: key(), ...more }, caller);

/** One synthetic event of the gate, right unless a test makes it wrong. */
export const event = (more: object = {}) => ({
  eventId: key(),
  schoolRef: 'SCH-RAJARBAG',
  deviceId: 'DEV-RAJARBAG-GATE',
  employeeRef: 'TCH-2033',
  at: '2026-11-17T10:40:00+06:00',
  sentAt: '2026-11-17T10:41:00+06:00',
  direction: 'in',
  ...more,
});
export const deliver = (more: object = {}, caller: Caller = anis) =>
  post('/hr/attendance/events', event(more), caller);

export const correction = (more: object = {}) => ({
  date: '2026-11-16',
  additions: [{ time: '14:35', nextDay: false, direction: 'out' }],
  ignored: [],
  reason: 'The gate device was off',
  submissionKey: key(),
  ...more,
});

/* ----------------------------------------------------------------- Payroll */

export const everybody = async (month = '2026-10') => {
  const { items } = await ok(get(`/payroll/candidates?month=${month}`, anis));
  return (items as { employee: { id: string }; reason: string | null }[])
    .filter((row) => row.reason === null)
    .map((row) => row.employee.id);
};

export async function draft(
  people?: string[],
  month = '2026-10',
  caller: Caller = anis,
): Promise<PayrollRun> {
  const employeeIds = people?.map((person) => staffId(person)) ?? (await everybody(month));
  const body = { month, employeeIds, submissionKey: key() };
  return ok(post('/payroll/runs', body, caller), 201);
}

export const review = (
  run: Pick<PayrollRun, 'id' | 'version'>,
  person: string,
  more: object = {},
  caller: Caller = anis,
) =>
  put(
    `/payroll/runs/${run.id}/lines/${staffId(person)}`,
    { version: run.version, decisions: [], adjustments: [], submissionKey: key(), ...more },
    caller,
  );

/** Applies whatever the policy suggested, the way a careful officer goes down the list. */
export async function reviewed(run: PayrollRun): Promise<PayrollRun> {
  let now = run;
  for (const line of run.lines) {
    if (line.attendanceDeductions.length === 0) continue;
    const decisions = line.attendanceDeductions.map(({ kind }) => ({
      kind,
      decision: 'applied',
      reason: '',
    }));
    now = await ok(review(now, line.employee.id.replace('mbr_rajarbag_', ''), { decisions }));
  }
  return now;
}

export const runStep = (
  run: Pick<PayrollRun, 'id' | 'version'>,
  what: string,
  more: object = {},
  caller: Caller = anis,
) => step(`/payroll/runs/${run.id}/${what}`, run.version, more, caller);

export async function submitted(people?: string[]): Promise<PayrollRun> {
  return ok(runStep(await reviewed(await draft(people)), 'submission'));
}
export async function approved(people?: string[]): Promise<PayrollRun> {
  const run = await submitted(people);
  return ok(runStep(run, 'decision', { decision: 'approved', note: '' }, mahbub));
}
export async function published(people?: string[]): Promise<PayrollRun> {
  return ok(runStep(await approved(people), 'publication'));
}

export const payableOf = (runId: string, caller: Caller = jahangir): Promise<PayrollPayable> =>
  ok(get(`/payroll/payables/${runId}`, caller));
export const bank = () => records().ledgerAccounts.find((row) => row.code === '1010')!.id;

export const payout = (
  payable: Pick<PayrollPayable, 'runId' | 'version'>,
  lines: [person: string, amountMinor: number][],
  more: object = {},
  caller: Caller = jahangir,
) =>
  step(
    `/payroll/payables/${payable.runId}/settlements`,
    payable.version,
    {
      moneyAccountId: bank(),
      on: '2026-11-17',
      reference: key(),
      lines: lines.map(([person, amountMinor]) => ({ employeeId: staffId(person), amountMinor })),
      ...more,
    },
    caller,
  );

export const salaryJournals = () =>
  records().journals.filter((journal) => journal.source === 'payroll');
export const balance = (code: string) => {
  const { ledgerAccounts, journals } = records();
  const { id } = ledgerAccounts.find((row) => row.code === code)!;
  return journals
    .flatMap((journal) => journal.lines)
    .filter((line) => line.accountId === id)
    .reduce((sum, line) => sum + line.debitMinor - line.creditMinor, 0);
};

/** What the ledger owes to staff is exactly what the approved payrolls still have to pay. */
export async function salariesAgree() {
  for (const journal of records().journals) {
    const sides = journal.lines.reduce((sum, row) => sum + row.debitMinor - row.creditMinor, 0);
    expect(sides, journal.number).toBe(0);
  }
  const { items } = await ok(get('/payroll/payables?pageSize=100', jahangir));
  const open = (items as PayrollPayable[]).reduce((sum, row) => sum + row.outstandingMinor, 0);
  expect(balance('2010')).toBe(-open + 0);
  const ids = salaryJournals().map((journal) => journal.sourceId);
  expect(new Set(ids).size).toBe(ids.length);
}
