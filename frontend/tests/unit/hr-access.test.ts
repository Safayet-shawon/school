// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/api/query-keys';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';
import { expectToMatch } from './contract-check';
import { openModule, read, setUpMockApi, type Caller } from './mock-api';
import { get, post, put } from './phase-03';
import {
  anis,
  approved,
  changesNothing,
  draft,
  farhana,
  golam,
  jahangir,
  key,
  mahbub,
  nasrin,
  ok,
  published,
  records,
  sadia,
  staffId,
} from './phase-10';
import { variantsOf } from './request-shapes';

setUpMockApi();

const tahmid = { account: 'usr_tahmid' };
const shirin = { account: 'usr_shirin' };
const kamrul = { account: 'usr_kamrul' };
const seeded = 'prl_rajarbag_00001';

/** Everything the office reads, with the people who may, out of those tried below. */
const office: [path: string, template: string, readers: Caller[]][] = [
  ['/hr/overview', '/hr/overview', [anis, farhana, mahbub]],
  ['/hr/employees?pageSize=100', '/hr/employees', [anis, farhana, mahbub]],
  [`/hr/employees/${staffId('nasrin')}`, '/hr/employees/{employeeId}', [anis, farhana, mahbub]],
  [
    `/hr/employees/${staffId('nasrin')}/attendance?month=2026-10`,
    '/hr/employees/{employeeId}/attendance',
    [anis, farhana, mahbub],
  ],
  [
    `/hr/employees/${staffId('nasrin')}/salary`,
    '/hr/employees/{employeeId}/salary',
    [anis, farhana, mahbub],
  ],
  ['/hr/tasks?pageSize=100', '/hr/tasks', [anis, farhana, mahbub]],
  ['/hr/attendance/daily?pageSize=100', '/hr/attendance/daily', [anis, farhana, mahbub]],
  ['/hr/attendance/monthly?month=2026-10', '/hr/attendance/monthly', [anis, farhana, mahbub]],
  ['/hr/attendance/corrections', '/hr/attendance/corrections', [anis, farhana, mahbub]],
  ['/hr/attendance/events?pageSize=100', '/hr/attendance/events', [anis, farhana, mahbub]],
  ['/hr/leave/requests', '/hr/leave/requests', [anis, farhana, mahbub]],
  ['/hr/leave/types', '/hr/leave/types', [anis, farhana, mahbub]],
  ['/hr/policy', '/hr/policy', [anis, farhana, mahbub]],
  ['/hr/pay-components', '/hr/pay-components', [anis, farhana, mahbub]],
  ['/payroll/runs', '/payroll/runs', [anis, farhana, mahbub]],
  ['/payroll/candidates?month=2026-10', '/payroll/candidates', [anis, farhana, mahbub]],
  [`/payroll/runs/${seeded}`, '/payroll/runs/{runId}', [anis, farhana, mahbub]],
  [
    `/payroll/runs/${seeded}/payslips/${staffId('nasrin')}`,
    '/payroll/runs/{runId}/payslips/{employeeId}',
    [anis, farhana, mahbub],
  ],
  ['/payroll/payables', '/payroll/payables', [jahangir, farhana, mahbub]],
  [`/payroll/payables/${seeded}`, '/payroll/payables/{runId}', [jahangir, farhana, mahbub]],
];
const everyone = [anis, farhana, mahbub, jahangir, nasrin, golam, kamrul, tahmid, shirin];

describe('who may read what', () => {
  it.each(office)('GET %s', async (path, template, readers) => {
    for (const caller of everyone) {
      const answer = await get(path, caller);
      const may = readers.includes(caller);
      expect(answer.status, caller.account).toBe(may ? 200 : 403);
      if (may) expectToMatch(answer.body, template, 'get', 200);
    }
  });

  const own = [
    '/me/staff',
    '/me/staff/attendance?month=2026-10',
    '/me/staff/corrections',
    '/me/staff/leave',
    '/me/staff/tasks',
    '/me/staff/payslips',
    `/me/staff/payslips/${seeded}`,
  ];
  it.each(own)('GET %s is for everybody who works here, about themselves', async (path) => {
    const template = path.split('?')[0]!.replace(seeded, '{runId}');
    for (const [caller, code] of [
      [nasrin, 'TCH-2041'],
      [kamrul, 'ADM-1014'],
      [jahangir, 'ACC-1007'],
    ] as const) {
      const answer = await get(path, caller);
      expect(answer.status, caller.account).toBe(200);
      expectToMatch(answer.body, template, 'get', 200);
      if ('employee' in answer.body) expect(answer.body.employee.employeeId).toBe(code);
    }
    for (const caller of [tahmid, shirin]) {
      expect((await get(path, caller)).status, caller.account).toBe(403);
    }
  });

  it('needs an account at all', async () => {
    expect((await get('/me/staff', {})).status).toBe(401);
    expect((await get('/hr/employees', {})).status).toBe(401);
  });
});

describe('another school', () => {
  const shapla = { ...farhana, tenant: 'shapla' };
  // Its plan has no HR, which alone would refuse everything here. With HR, only the school decides.
  const openHr = () => openModule('shapla', 'hr');

  it('is refused while HR is not part of its plan', async () => {
    expect((await get('/hr/employees', shapla)).status).toBe(403);
    openHr();
    expect((await get('/hr/employees', shapla)).status).toBe(200);
  });

  it('does not find the people and payrolls of this one', async () => {
    openHr();
    for (const path of [
      `/hr/employees/${staffId('golam')}`,
      `/hr/employees/${staffId('golam')}/salary`,
      `/hr/employees/${staffId('golam')}/attendance`,
      `/payroll/runs/${seeded}`,
      `/payroll/payables/${seeded}`,
      `/me/staff/payslips/${seeded}`,
    ]) {
      expect((await get(path, shapla)).status, path).toBe(404);
    }
    const { items } = await ok(get('/hr/employees?pageSize=100', shapla));
    expect(items).toHaveLength(5);
    expect(JSON.stringify(items)).not.toContain('_rajarbag_');
  });

  it('starts without payrolls and leaves this one untouched', async () => {
    openHr();
    expect((await ok(get('/payroll/runs', shapla))).items).toEqual([]);
    const body = {
      month: '2026-10',
      employeeIds: [staffId('nasrin')],
      submissionKey: key(),
    };
    const answer = await changesNothing(() => post('/payroll/runs', body, shapla));
    expect(answer).toMatchObject({ status: 422, body: { fields: { 'employeeIds.0': 'unknown' } } });
  });
});

describe('salaries stay with the people who need them', () => {
  /** Every amount of the salaries, the way it would look in an answer. */
  const amounts = () => {
    const { salaries } = records();
    return [...new Set(salaries.map((row) => row.baseMinor))].map((minor) => `:${minor}`);
  };
  const leaks = (body: unknown) => amounts().filter((text) => JSON.stringify(body).includes(text));

  it('never in lists of employees, members, attendance or the accounts office', async () => {
    await published();
    for (const [path, caller] of [
      ['/hr/overview', anis],
      ['/hr/employees?pageSize=100', anis],
      [`/hr/employees/${staffId('nasrin')}`, anis],
      ['/hr/attendance/monthly?month=2026-10&pageSize=100', anis],
      ['/payroll/payables', jahangir],
      ['/finance/journals?pageSize=100', jahangir],
      ['/members?pageSize=100', farhana],
      ['/audit?pageSize=100', farhana],
      ['/activity', farhana],
      ['/notifications', farhana],
      ['/notifications', nasrin],
      ['/notifications', jahangir],
      ['/session', nasrin],
      ['/me/staff', golam],
    ] as const) {
      const answer = await get(path, caller);
      expect(answer.status, path).toBe(200);
      expect(leaks(answer.body), path).toEqual([]);
      expect(JSON.stringify(answer.body), path).not.toContain('baseMinor');
    }
  });

  it('shows the accounts office net amounts and nothing of how they came about', async () => {
    const run = await approved(['nasrin', 'habibur']);
    const { body } = await get(`/payroll/payables/${run.id}`, jahangir);
    for (const word of ['baseMinor', 'allowances', 'attendance', 'withheld', 'grossMinor']) {
      expect(JSON.stringify(body)).not.toContain(`"${word}"`);
    }
  });

  it('writes no amount and no reason of pay into the history of the school', async () => {
    const before = records().audit.length;
    const { version } = await ok(get(`/hr/employees/${staffId('golam')}`, anis));
    await ok(
      post(
        `/hr/employees/${staffId('golam')}/salary`,
        {
          version,
          month: '2026-11',
          baseMinor: 7_654_321,
          lines: [],
          reason: 'Raised to 76543.21',
          submissionKey: key(),
        },
        anis,
      ),
    );
    const run = await draft(['golam']);
    const adjustments = [{ kind: 'addition', amountMinor: 1_234_567, reason: 'Gift of 12345.67' }];
    await ok(
      put(
        `/payroll/runs/${run.id}/lines/${staffId('golam')}`,
        { version: run.version, decisions: [], adjustments, submissionKey: key() },
        anis,
      ),
    );
    const { audit, activity, notifications } = records();
    expect(audit.length).toBeGreaterThan(before + 2);
    const written = JSON.stringify([audit, activity, notifications]);
    expect(written).not.toMatch(/7654321|76543|1234567|12345\.67/);
  });

  it('names nobody in a notification', async () => {
    await published(['nasrin']);
    const { notifications, people } = records();
    const own = notifications.filter(({ kind }) => kind === 'staff');
    expect(own.length).toBeGreaterThan(3);
    for (const { title } of own) {
      expect(title.en).not.toMatch(/\d/);
      for (const { name } of Object.values(people)) expect(title.en).not.toContain(name.en);
    }
  });

  it('gives a payslip notice to its own person only', async () => {
    await published(['nasrin']);
    const seen = async (caller: Caller) =>
      ((await get('/notifications', caller)).body as { target: string }[]).filter(
        ({ target }) => target === 'my_payslips',
      );
    expect(await seen(nasrin)).toHaveLength(1);
    expect(await seen(sadia)).toHaveLength(0);
    expect(await seen(tahmid)).toHaveLength(0);
  });
});

describe('files', () => {
  const ask = (report: string, caller: Caller, filters: object = {}) =>
    post('/hr/exports', { report, filters }, caller);

  it('need the permission of their page', async () => {
    const payroll = { runId: seeded };
    for (const report of ['employees', 'attendance_daily', 'attendance_monthly', 'leave']) {
      const answer = await ask(report, anis);
      expect(answer.status, report).toBe(201);
      expectToMatch(answer.body, '/hr/exports', 'post', 201);
      expect(answer.body.rows.length, report).toBeGreaterThan(3);
      for (const caller of [jahangir, nasrin, tahmid]) {
        expect((await changesNothing(() => ask(report, caller))).status).toBe(403);
      }
    }
    expect((await ask('payroll', anis, payroll)).status).toBe(201);
    expect((await ask('payroll', jahangir, payroll)).status).toBe(403);
    expect((await ask('payroll', anis, { runId: 'prl_shapla_00001' })).status).toBe(404);
    expect((await ask('employees', anis, { status: 'x' })).status).toBe(422);
  });

  it('never carry the reason of a leave, and are written into the history without amounts', async () => {
    const leave = await ok(ask('leave', anis), 201);
    expect(JSON.stringify(leave)).not.toContain('Fever');
    await ok(ask('payroll', anis, { runId: seeded }), 201);
    expect(records().audit[0]).toMatchObject({ resource: 'hr_export', changes: [] });
  });
});

/* ---------------------------------------------------- Every change of a record */

const submissionKey = 'a-key-of-its-own';
const command = { version: 1, submissionKey };
const name = { en: 'Name', bn: 'নাম' };
const words = { ...command, reason: 'r' };
const correction = {
  date: '2026-11-16',
  additions: [{ time: '14:30', nextDay: false, direction: 'out' }],
  ignored: ['p'],
  reason: 'r',
  submissionKey,
};
const rules = {
  graceMinutes: 10,
  clockDifferenceMinutes: 10,
  correctionDays: 10,
  unpaidDayDivisor: 30,
  latesPerDay: 3,
};

const changes: ['post' | 'put', string, object, Caller][] = [
  [
    'put',
    '/hr/employees/{employeeId}',
    {
      version: 1,
      title: name,
      department: name,
      employmentType: 'permanent',
      employmentStatus: 'active',
      joinedOn: '2026-01-01',
      endedOn: null,
      contacts: { phone: '', email: '', address: '', emergencyName: '', emergencyPhone: '' },
      reason: '',
      submissionKey,
    },
    anis,
  ],
  [
    'post',
    '/hr/employees/{employeeId}/schedules',
    {
      ...command,
      from: '2026-11-18',
      days: [{ weekday: 0, startsAt: '09:00', endsAt: '17:00' }],
      note: '',
    },
    anis,
  ],
  [
    'post',
    '/hr/employees/{employeeId}/salary',
    {
      ...command,
      month: '2026-11',
      baseMinor: 100,
      lines: [{ componentId: 'c', amountMinor: 100 }],
      reason: 'r',
    },
    anis,
  ],
  [
    'post',
    '/hr/tasks',
    {
      employeeId: 'e',
      kind: 'task',
      title: name,
      details: '',
      from: '2026-11-17',
      until: null,
      submissionKey,
    },
    anis,
  ],
  ['post', '/hr/tasks/{taskId}/status', { ...command, status: 'cancelled', note: '' }, anis],
  ['post', '/hr/attendance/corrections', { ...correction, employeeId: 'e' }, anis],
  [
    'post',
    '/hr/attendance/corrections/{correctionId}/decision',
    { ...command, decision: 'approved', note: '' },
    anis,
  ],
  [
    'post',
    '/hr/attendance/events',
    {
      eventId: 'e',
      schoolRef: 's',
      deviceId: 'd',
      employeeRef: 'r',
      at: 't',
      sentAt: 't',
      direction: null,
    },
    anis,
  ],
  [
    'post',
    '/hr/attendance/events/{eventId}/decision',
    { ...command, decision: 'accepted', note: 'n' },
    anis,
  ],
  [
    'post',
    '/hr/leave/requests/{leaveId}/decision',
    { ...command, decision: 'approved', note: '' },
    anis,
  ],
  ['post', '/hr/leave/types', { name, paid: true, yearlyDays: 10, submissionKey }, anis],
  [
    'put',
    '/hr/leave/types/{typeId}',
    { ...command, name, paid: true, yearlyDays: 10, status: 'active' },
    anis,
  ],
  ['post', '/hr/policy', { from: '2026-11-18', ...rules, reason: 'r', submissionKey }, anis],
  ['post', '/hr/pay-components', { name, kind: 'allowance', submissionKey }, anis],
  ['put', '/hr/pay-components/{componentId}', { ...command, name, status: 'active' }, anis],
  ['post', '/hr/exports', { report: 'employees', filters: {} }, anis],
  ['post', '/payroll/runs', { month: '2026-10', employeeIds: ['e'], submissionKey }, anis],
  ['post', '/payroll/runs/{runId}/refresh', command, anis],
  [
    'put',
    '/payroll/runs/{runId}/lines/{employeeId}',
    {
      ...command,
      decisions: [{ kind: 'absence', decision: 'applied', reason: '' }],
      adjustments: [{ kind: 'addition', amountMinor: 100, reason: 'r' }],
    },
    anis,
  ],
  ['post', '/payroll/runs/{runId}/submission', command, anis],
  [
    'post',
    '/payroll/runs/{runId}/decision',
    { ...command, decision: 'approved', note: '' },
    mahbub,
  ],
  ['post', '/payroll/runs/{runId}/publication', command, anis],
  ['post', '/payroll/runs/{runId}/cancellation', words, anis],
  ['post', '/payroll/runs/{runId}/reversal', words, mahbub],
  [
    'post',
    '/payroll/payables/{runId}/settlements',
    {
      ...command,
      moneyAccountId: 'm',
      on: '2026-11-17',
      reference: 'r',
      lines: [{ employeeId: 'e', amountMinor: 100 }],
    },
    jahangir,
  ],
  ['post', '/payroll/settlements/{settlementId}/reversal', words, mahbub],
  ['post', '/me/staff/corrections', correction, nasrin],
  ['post', '/me/staff/corrections/{correctionId}/cancellation', { ...command, reason: '' }, nasrin],
  [
    'post',
    '/me/staff/leave',
    { typeId: 't', from: '2026-11-22', to: '2026-11-23', reason: 'r', submissionKey },
    nasrin,
  ],
  ['post', '/me/staff/leave/{leaveId}/cancellation', { ...command, reason: '' }, nasrin],
  ['post', '/me/staff/tasks/{taskId}/status', { ...command, status: 'done', note: '' }, nasrin],
];
const address = (template: string) => template.replaceAll(/\{\w+\}/g, 'nobody');
const sendTo = (method: 'post' | 'put', template: string, body: unknown, caller: Caller) =>
  (method === 'post' ? post : put)(address(template), body, caller);

describe('every change', () => {
  it.each(changes)('%s %s is refused to others', async (method, template, body) => {
    const outsiders = template.startsWith('/me/')
      ? [tahmid, shirin]
      : [golam, kamrul, tahmid, shirin];
    await changesNothing(async () => {
      for (const caller of outsiders) {
        const answer = await sendTo(method, template, body, caller);
        expect(answer.status, caller.account).toBe(403);
      }
    });
  });

  it.each(changes)('%s %s follows its contract', async (method, template, good, caller) => {
    const { broken, atLimit } = variantsOf(template, method, good);
    expect(broken.length).toBeGreaterThan(1);
    await changesNothing(async () => {
      for (const { name: what, body, at } of broken) {
        const answer = await sendTo(method, template, body, caller);
        expect(answer.status, what).toBe(422);
        if (at) {
          const named = Object.keys(answer.body.fields);
          const place = named.some((field) => at.startsWith(field) || field.startsWith(at));
          expect(place, `${what} → ${named.join()}`).toBe(true);
        }
      }
    });
    for (const { name: what, body } of atLimit) {
      const answer = await sendTo(method, template, body, caller);
      const { status } = answer;
      // The form is right. Whether the record exists or allows it is another question.
      if (status === 422) {
        const codes = Object.values(answer.body.fields as Record<string, string>);
        expect(codes, what).not.toContain('too_long');
        expect(codes, what).not.toContain('number');
        expect(codes, what).not.toContain('malformed');
      } else expect(status, what).toBeLessThan(500);
    }
  });

  it('of a missing record is not found', async () => {
    for (const [method, template, body, caller] of changes) {
      if (!template.includes('{')) continue;
      const answer = await changesNothing(() => sendTo(method, template, body, caller));
      expect(answer.status, template).toBe(404);
    }
  });
});

describe('what the browser keeps', () => {
  it('is separate for every person and school', async () => {
    const people = await Promise.all([
      read('/session', anis),
      read('/session', nasrin),
      read('/session', jahangir),
      read('/session', farhana),
      read('/session', { ...farhana, tenant: 'shapla' }),
    ]);
    const keys = people.flatMap((session: Session) => {
      const all = queryKeys(cacheContext(session));
      return [
        all.admin.staff.salary('m'),
        all.admin.staff.run('r'),
        all.admin.staff.payable('r'),
        all.own.staff.home,
        all.own.staff.payslip('r'),
      ];
    });
    expect(new Set(keys.map((item) => JSON.stringify(item))).size).toBe(keys.length);
  });
});
