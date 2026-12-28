// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { PayrollRun, Payslip } from '@/api/types';
import { postPayroll } from '@/mocks/data/payroll';
import { post } from './phase-03';
import { setUpMockApi } from './mock-api';
import { get } from './phase-03';
import {
  anis,
  approved,
  balance,
  bank,
  changesNothing,
  draft,
  employeeOf,
  everybody,
  farhana,
  golam,
  habibur,
  jahangir,
  key,
  mahbub,
  nasrin,
  ok,
  payableOf,
  payout,
  published,
  records,
  review,
  reviewed,
  roksana,
  runStep,
  salariesAgree,
  salaryJournals,
  staffId,
  step,
  submitted,
} from './phase-10';

setUpMockApi();

const line = (run: PayrollRun, person: string) =>
  run.lines.find((row) => row.employee.id === staffId(person))!;

describe('a payroll from the draft to the payslip', () => {
  it('goes through every step, and the ledger follows', async () => {
    await salariesAgree();
    const before = balance('5300');
    const run = await submitted();
    expect(run.lines).toHaveLength(17);
    // Nothing reaches the ledger before somebody approves.
    expect(balance('5300')).toBe(before);

    const done = await ok(runStep(run, 'decision', { decision: 'approved', note: '' }, mahbub));
    expect(done).toMatchObject({ status: 'approved', settlement: 'unpaid', settledMinor: 0 });
    const cost = done.netMinor + done.withheldMinor;
    expect(balance('5300')).toBe(before + cost);
    await salariesAgree();
    expect((await get(`/me/staff/payslips/${run.id}`, nasrin)).status).toBe(404);

    const shown = await ok(runStep(done, 'publication'));
    const slip: Payslip = await ok(get(`/me/staff/payslips/${run.id}`, nasrin));
    expect(slip).toMatchObject({ settlement: 'unpaid', netMinor: line(shown, 'nasrin').netMinor });

    const payable = await payableOf(run.id);
    const money = balance('1010');
    const lines = payable.lines
      .filter((row) => !row.own)
      .map((row): [string, number] => [
        row.employee.id.replace('mbr_rajarbag_', ''),
        row.outstandingMinor,
      ]);
    const paid = await ok(payout(payable, lines));
    expect(paid.settlement).toBe('partly_paid');
    const total = lines.reduce((sum, [, amount]) => sum + amount, 0);
    expect(balance('1010')).toBe(money - total);
    await salariesAgree();
    const own = paid.lines.find((row: { own: boolean }) => row.own);
    const rest = await ok(payout(paid, [['jahangir', own.outstandingMinor]], {}, farhana));
    expect(rest).toMatchObject({ settlement: 'paid', outstandingMinor: 0 });
    expect((await ok(get(`/me/staff/payslips/${run.id}`, nasrin))).settlement).toBe('paid');
    await salariesAgree();
  });

  it('suggests what the policy says and takes nothing by itself', async () => {
    const run = await draft();
    const absent = line(run, 'habibur');
    expect(absent.attendanceDeductions).toMatchObject([
      { kind: 'absence', days: 1, divisor: 30, amountMinor: 55_000, decision: 'proposed' },
    ]);
    expect(absent.netMinor).toBe(absent.grossMinor - 82_500);
    expect(line(run, 'shamima').attendanceDeductions[0]).toMatchObject({ kind: 'unpaid_leave' });
    // Paid leave and late arrivals take nothing under these rules.
    expect(line(run, 'sadia').attendanceDeductions).toEqual([]);
    expect(line(run, 'delwar')).toMatchObject({ attendanceDeductions: [] });
    expect(line(run, 'delwar').attendance.lateDays).toBe(4);
    const refused = await changesNothing(() => runStep(run, 'submission'));
    expect(refused).toMatchObject({ status: 409, body: { fields: { run: 'blocking_issues' } } });
  });

  it('keeps reviewed deductions visible, with who decided and why', async () => {
    const run = await draft(['habibur']);
    const waived = { kind: 'absence', decision: 'waived', reason: '' };
    const silent = await changesNothing(() => review(run, 'habibur', { decisions: [waived] }));
    expect(silent.body.fields).toEqual({ 'decisions.0.reason': 'required' });
    const answer: PayrollRun = await ok(
      review(run, 'habibur', {
        decisions: [{ ...waived, reason: 'He was at a training' }],
        adjustments: [{ kind: 'addition', amountMinor: 50_000, reason: 'Extra classes' }],
      }),
    );
    const after = line(answer, 'habibur');
    expect(after.attendanceDeductions[0]).toMatchObject({
      decision: 'waived',
      reason: 'He was at a training',
      decidedBy: { en: 'Anisur Rahman' },
    });
    expect(after.netMinor).toBe(line(run, 'habibur').netMinor + 50_000);
  });
});

describe('one payroll for one person and month', () => {
  it('refuses a second one, also inside a longer list', async () => {
    await draft(['nasrin']);
    const again = await changesNothing(() =>
      post(
        '/payroll/runs',
        {
          month: '2026-10',
          employeeIds: [staffId('golam'), staffId('nasrin')],
          submissionKey: key(),
        },
        anis,
      ),
    );
    expect(again).toMatchObject({
      status: 409,
      body: { fields: { 'employeeIds.1': 'in_other_run' } },
    });
    expect(await everybody()).not.toContain(staffId('nasrin'));
  });

  it('answers the same request twice with the same payroll', async () => {
    const body = { month: '2026-10', employeeIds: [staffId('golam')], submissionKey: key() };
    const first = await post('/payroll/runs', body, anis);
    const second = await post('/payroll/runs', body, anis);
    expect(second).toEqual(first);
    const other = await post('/payroll/runs', { ...body, month: '2026-09' }, anis);
    expect(other).toMatchObject({
      status: 409,
      body: { fields: { submissionKey: 'used_for_other_content' } },
    });
  });

  it('opens the month again when a draft is dropped', async () => {
    const run = await draft(['nasrin']);
    await ok(runStep(run, 'cancellation', { reason: 'Started by mistake' }));
    expect((await draft(['nasrin'])).id).not.toBe(run.id);
  });

  it.each([
    ['2026-11', 'not_over'],
    ['2026-12', 'not_over'],
    ['2026-08', 'too_early'],
  ])('refuses %s', async (month, code) => {
    const body = { month, employeeIds: [staffId('golam')], submissionKey: key() };
    const answer = await changesNothing(() => post('/payroll/runs', body, anis));
    expect(answer).toMatchObject({ status: 422, body: { fields: { month: code } } });
  });
});

describe('preparing, approving and paying are three people', () => {
  it('refuses the approval of anybody who worked on it', async () => {
    const run = await draft(['nasrin'], '2026-10', farhana);
    const sent = await ok(runStep(run, 'submission', {}, farhana));
    const decision = { decision: 'approved', note: '' };
    const self = await changesNothing(() => runStep(sent, 'decision', decision, farhana));
    expect(self).toMatchObject({ status: 409, body: { fields: { decision: 'contributed' } } });
    const officer = await changesNothing(() => runStep(sent, 'decision', decision, anis));
    expect(officer.status).toBe(403);
    await ok(runStep(sent, 'decision', decision, mahbub));
  });

  it('refuses the approval of a draft', async () => {
    const run = await draft(['nasrin']);
    const answer = await changesNothing(() =>
      runStep(run, 'decision', { decision: 'approved', note: '' }, mahbub),
    );
    expect(answer).toMatchObject({ status: 409, body: { fields: { run: 'state' } } });
  });

  it('refuses the approval of own extra pay', async () => {
    const run = await draft(['mahbub', 'nasrin']);
    const extra = [{ kind: 'addition', amountMinor: 100, reason: 'Bonus' }];
    const more = await ok(review(run, 'mahbub', { adjustments: extra }));
    const sent = await ok(runStep(more, 'submission'));
    const answer = await changesNothing(() =>
      runStep(sent, 'decision', { decision: 'approved', note: '' }, mahbub),
    );
    expect(answer.body.fields).toEqual({ decision: 'own_pay_changed' });
    await ok(runStep(sent, 'decision', { decision: 'approved', note: '' }, farhana));
  });

  it('lets nobody review the own line', async () => {
    const run = await draft(['anis']);
    const answer = await changesNothing(() => review(run, 'anis'));
    expect(answer).toMatchObject({ status: 409, body: { fields: { record: 'own_record' } } });
  });

  it('refuses a payout by whoever prepared or approved it', async () => {
    const run = await approved(['nasrin']);
    const payable = await payableOf(run.id, mahbub);
    const { netMinor } = line(run, 'nasrin');
    const boss = await changesNothing(() => payout(payable, [['nasrin', netMinor]], {}, mahbub));
    expect(boss.body.fields).toEqual({ run: 'approved_by_you' });
    const officer = await changesNothing(() => payout(payable, [['nasrin', netMinor]], {}, anis));
    expect(officer.status).toBe(403);
    const teacher = await changesNothing(() => payout(payable, [['nasrin', netMinor]], {}, nasrin));
    expect(teacher.status).toBe(403);
  });

  it('sends it back with a reason and lets it come again', async () => {
    const sent = await submitted(['nasrin']);
    const silent = await runStep(sent, 'decision', { decision: 'returned', note: ' ' }, mahbub);
    expect(silent).toMatchObject({ status: 422, body: { fields: { note: 'required' } } });
    const back = await ok(
      runStep(sent, 'decision', { decision: 'returned', note: 'Check it' }, mahbub),
    );
    expect(back.status).toBe('returned');
    expect(salaryJournals().filter((row) => row.sourceId.includes(back.id))).toEqual([]);
    expect((await ok(runStep(back, 'submission'))).status).toBe('submitted');
  });
});

describe('approved figures', () => {
  it('stay the same whatever changes afterwards', async () => {
    const run = await published(['habibur', 'nasrin']);
    const before: Payslip = await ok(get(`/me/staff/payslips/${run.id}`, habibur));
    const { version } = await employeeOf('habibur');
    await ok(
      step(`/hr/employees/${staffId('habibur')}/salary`, version, {
        month: '2026-11',
        baseMinor: 9_900_000,
        lines: [],
        reason: 'New grade',
      }),
    );
    // The absence of October is explained after all.
    const asked = await ok(
      post(
        '/hr/attendance/corrections',
        {
          employeeId: staffId('habibur'),
          date: '2026-10-20',
          additions: [
            { time: '07:45', nextDay: false, direction: 'in' },
            { time: '14:30', nextDay: false, direction: 'out' },
          ],
          ignored: [],
          reason: 'He was at a training',
          submissionKey: key(),
        },
        anis,
      ),
      201,
    );
    await ok(
      step(
        `/hr/attendance/corrections/${asked.id}/decision`,
        asked.version,
        { decision: 'approved', note: '' },
        farhana,
      ),
    );
    expect(await ok(get(`/me/staff/payslips/${run.id}`, habibur))).toEqual(before);
    const now = await ok(get(`/payroll/runs/${run.id}`, anis));
    expect(now).toMatchObject({ outdated: false, revision: 1, netMinor: run.netMinor });
  });

  it('refuse a salary for a month that was approved', async () => {
    await approved(['nasrin']);
    const { version } = await employeeOf('nasrin');
    const answer = await changesNothing(() =>
      step(`/hr/employees/${staffId('nasrin')}/salary`, version, {
        month: '2026-10',
        baseMinor: 100,
        lines: [],
        reason: 'x',
      }),
    );
    expect(answer).toMatchObject({ status: 422, body: { fields: { month: 'too_early' } } });
  });

  it('are worked out again before approval when something changed', async () => {
    const run = await draft(['nasrin']);
    const { version } = await employeeOf('nasrin');
    await ok(
      step(`/hr/employees/${staffId('nasrin')}/salary`, version, {
        month: '2026-10',
        baseMinor: 2_200_000,
        lines: [],
        reason: 'New grade',
      }),
    );
    expect((await ok(get(`/payroll/runs/${run.id}`, anis))).outdated).toBe(true);
    const old = await changesNothing(() => runStep(run, 'submission'));
    expect(old.body.fields).toEqual({ run: 'outdated' });
    const fresh = await ok(runStep(run, 'refresh'));
    expect(fresh).toMatchObject({ outdated: false, netMinor: 2_200_000 });
    await ok(runStep(fresh, 'submission'));
  });
});

describe('the ledger', () => {
  it('gets one entry for each stage, named after it', async () => {
    const run = await approved(['nasrin']);
    const { netMinor } = line(run, 'nasrin');
    const paid = await ok(payout(await payableOf(run.id), [['nasrin', netMinor]]));
    const own = salaryJournals().filter(
      (row) => row.sourceId.includes(run.id) || row.sourceId.includes(paid.payouts[0].id),
    );
    expect(own.map((row) => row.sourceId)).toEqual([
      `payroll:${run.id}:accrual`,
      `payroll:${paid.payouts[0].id}:payout`,
    ]);
    const code = (id: string) => records().ledgerAccounts.find((row) => row.id === id)!.code;
    const sides = own.map((row) =>
      row.lines.map((side) => [code(side.accountId), side.debitMinor, side.creditMinor]),
    );
    const cost = netMinor + run.withheldMinor;
    expect(sides).toEqual([
      [
        ['5300', cost, 0],
        ['2010', 0, netMinor],
        ['2020', 0, run.withheldMinor],
      ],
      [
        ['2010', netMinor, 0],
        ['1010', 0, netMinor],
      ],
    ]);
    // Nobody can read a person out of the journal.
    expect(JSON.stringify(own.map((row) => row.narration))).not.toMatch(/Nasrin/);
  });

  it('accepts a repeated posting and refuses the same stage with other content', () => {
    const data = structuredClone(records());
    const first = data.journals.find((row) => row.source === 'payroll')!;
    const by = { at: first.at, byId: first.byId };
    const { sourceId, on, narration, lines } = first;
    const count = data.journals.length;
    expect(postPayroll(data, { sourceId, on, narration, lines }, by)).toBe(first);
    const more = lines.map((side) => ({
      ...side,
      debitMinor: side.debitMinor * 2,
      creditMinor: side.creditMinor * 2,
    }));
    expect(postPayroll(data, { sourceId, on, narration, lines: more }, by)).toBeNull();
    expect(postPayroll(data, { sourceId, on: '2026-10-01', narration, lines }, by)).toBeNull();
    expect(data.journals).toHaveLength(count);
  });

  it('does not count a repeated approval or payout twice', async () => {
    const sent = await submitted(['nasrin']);
    const body = {
      version: sent.version,
      decision: 'approved',
      note: '',
      submissionKey: key(),
    };
    const path = `/payroll/runs/${sent.id}/decision`;
    const first = await ok(post(path, body, mahbub));
    expect(await ok(changesNothing(() => post(path, body, mahbub)))).toEqual(first);
    const second = await changesNothing(() =>
      post(path, { ...body, submissionKey: key() }, mahbub),
    );
    expect(second.status).toBe(409);

    const payable = await payableOf(sent.id);
    const pay = {
      version: payable.version,
      moneyAccountId: bank(),
      on: '2026-11-17',
      reference: 'ONCE',
      lines: [{ employeeId: staffId('nasrin'), amountMinor: payable.outstandingMinor }],
      submissionKey: key(),
    };
    const door = `/payroll/payables/${sent.id}/settlements`;
    const paid = await ok(post(door, pay, jahangir));
    expect(await ok(changesNothing(() => post(door, pay, jahangir)))).toEqual(paid);
    const again = await changesNothing(() =>
      post(
        door,
        { ...pay, version: paid.version, reference: 'TWICE', submissionKey: key() },
        jahangir,
      ),
    );
    expect(again.body.fields).toEqual({ 'lines.0.amountMinor': 'more_than_outstanding' });
    await salariesAgree();
  });

  it('keeps its own way back away from the accounts office', async () => {
    const [journal] = salaryJournals();
    const answer = await changesNothing(() =>
      post(
        `/finance/journals/${journal!.id}/reversal`,
        { reason: 'x', submissionKey: key() },
        jahangir,
      ),
    );
    expect(answer.status).toBeGreaterThanOrEqual(400);
  });
});

describe('a payout', () => {
  it('is refused when it is wrong, and nothing is written', async () => {
    const run = await approved(['nasrin', 'jahangir', 'golam']);
    const payable = await payableOf(run.id);
    const { netMinor } = line(run, 'nasrin');
    const cases: [[string, number][], object, number, Record<string, string>][] = [
      [[['nasrin', netMinor + 1]], {}, 409, { 'lines.0.amountMinor': 'more_than_outstanding' }],
      [[['nasrin', 0]], {}, 422, { 'lines.0.amountMinor': 'number' }],
      [[['nasrin', 1.5]], {}, 422, { 'lines.0.amountMinor': 'number' }],
      [[['nasrin', -5]], {}, 422, { 'lines.0.amountMinor': 'number' }],
      [[['kaniz', 5]], {}, 422, { 'lines.0.employeeId': 'unknown' }],
      [[['jahangir', 5]], {}, 409, { 'lines.0.employeeId': 'own_pay' }],
      [
        [
          ['nasrin', 5],
          ['nasrin', 5],
        ],
        {},
        422,
        { 'lines.1.employeeId': 'twice' },
      ],
      [[], {}, 422, { lines: 'nothing_chosen' }],
      [[['nasrin', 5]], { on: '2026-11-18' }, 422, { on: 'future' }],
      [[['nasrin', 5]], { on: '2026-11-16' }, 422, { on: 'before_approval' }],
      [
        [['nasrin', 5]],
        { moneyAccountId: 'acc_rajarbag_5300' },
        422,
        { moneyAccountId: 'unknown' },
      ],
      [[['nasrin', 5]], { moneyAccountId: 'acc_shapla_1010' }, 422, { moneyAccountId: 'unknown' }],
      [[['nasrin', 5]], { reference: 'demo-bank-0926-1' }, 409, { reference: 'duplicate' }],
    ];
    for (const [lines, more, status, fields] of cases) {
      const answer = await changesNothing(() => payout(payable, lines, more));
      expect(answer, JSON.stringify([lines, more])).toMatchObject({ status, body: { fields } });
    }
  });

  it('never takes more than there is', async () => {
    const run = await approved();
    const payable = await payableOf(run.id);
    const cash = 'acc_rajarbag_1000';
    // Leaves a little in the cash box, less than the salaries.
    await ok(
      post(
        '/finance/entries',
        {
          kind: 'expense',
          accountId: 'acc_rajarbag_5110',
          moneyAccountId: cash,
          amountMinor: balance('1000') - 1_000,
          on: '2026-11-17',
          reference: 'BILL-1',
          party: 'Somebody',
          note: '',
          submissionKey: key(),
        },
        jahangir,
      ),
      201,
    );
    const lines = payable.lines
      .filter((row) => !row.own)
      .map((row): [string, number] => [
        row.employee.id.replace('mbr_rajarbag_', ''),
        row.outstandingMinor,
      ]);
    const answer = await changesNothing(() => payout(payable, lines, { moneyAccountId: cash }));
    expect(answer.body.fields).toEqual({ moneyAccountId: 'not_enough_money' });
  });

  it('can be part of it, and be turned round by somebody else', async () => {
    const run = await approved(['nasrin']);
    const paid = await ok(payout(await payableOf(run.id), [['nasrin', 100_000]]));
    expect(paid).toMatchObject({ settlement: 'partly_paid', settledMinor: 100_000 });
    const [first] = paid.payouts;
    const path = `/payroll/settlements/${first.id}/reversal`;
    const why = { reason: 'The bank refused it' };
    expect((await changesNothing(() => step(path, first.version, why, jahangir))).status).toBe(403);
    const back = await ok(step(path, first.version, why, mahbub));
    expect(back).toMatchObject({ settlement: 'unpaid', settledMinor: 0 });
    expect(back.payouts[0].reversalReason).toBe('The bank refused it');
    const twice = await changesNothing(() => step(path, first.version + 1, why, mahbub));
    expect(twice.status).toBe(409);
    await salariesAgree();
  });
});

describe('turning an approved payroll round', () => {
  it('needs another person and no payout, and opens the month again', async () => {
    const run = await approved(['nasrin']);
    const why = { reason: 'Wrong month' };
    const self = await changesNothing(() => runStep(run, 'reversal', why, mahbub));
    expect(self.body.fields).toEqual({ run: 'approved_by_you' });
    const before = balance('5300');
    const back = await ok(runStep(run, 'reversal', why, farhana));
    expect(back.status).toBe('reversed');
    expect(balance('5300')).toBe(before - back.netMinor - back.withheldMinor);
    await salariesAgree();
    expect((await get(`/payroll/payables/${run.id}`, jahangir)).status).toBe(404);
    expect((await draft(['nasrin'])).status).toBe('draft');
  });

  it('is refused once something was paid', async () => {
    const seeded = records().payrollRuns[0]!;
    const answer = await changesNothing(() =>
      runStep(seeded, 'reversal', { reason: 'x' }, farhana),
    );
    expect(answer.body.fields).toEqual({ run: 'paid_already' });
  });
});

describe('payslips', () => {
  it('show only the reader’s own, and only published ones', async () => {
    const { items } = await ok(get('/me/staff/payslips', roksana));
    expect(items).toMatchObject([{ month: '2026-09', settlement: 'partly_paid' }]);
    const run = await approved(['nasrin']);
    expect((await ok(get('/me/staff/payslips', nasrin))).items).toHaveLength(1);
    await ok(runStep(run, 'publication'));
    expect((await ok(get('/me/staff/payslips', nasrin))).items).toHaveLength(2);
    // Golam is not in this payroll. An invented ID gets the same answer.
    const other = await get(`/me/staff/payslips/${run.id}`, golam);
    const none = await get('/me/staff/payslips/prl_rajarbag_99999', golam);
    expect(other).toEqual(none);
    expect(other.status).toBe(404);
  });

  it('add up', async () => {
    const run = await ok(runStep(await reviewed(await draft()), 'submission'));
    for (const row of run.lines as PayrollRun['lines']) {
      expect(row.netMinor).toBe(row.grossMinor - row.deductionMinor);
    }
    const sum = (run.lines as PayrollRun['lines']).reduce((all, row) => all + row.netMinor, 0);
    expect(run.netMinor).toBe(sum);
  });
});
