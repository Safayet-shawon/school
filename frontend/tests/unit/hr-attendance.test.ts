// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { clock } from '@/mocks/clock';
import type { StaffDay } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { get, post, put } from './phase-03';
import {
  anis,
  changesNothing,
  correction,
  dayOf,
  deliver,
  employeeOf,
  event,
  farhana,
  golam,
  habibur,
  key,
  mahbub,
  nasrin,
  ok,
  records,
  sadia,
  staffId,
  step,
} from './phase-10';

setUpMockApi();

describe('the day of the staff', () => {
  it('shows who is here, on leave, late and not yet here', async () => {
    const { counts, items } = await ok(get('/hr/attendance/daily?pageSize=100', anis));
    expect(items).toHaveLength(18);
    expect(counts).toMatchObject({ expected: 17, onLeave: 1, absent: 0 });
    const status = (person: string) =>
      items.find((row: { employee: { id: string } }) => row.employee.id === staffId(person)).day
        .status;
    expect(status('selina')).toBe('on_leave');
    expect(status('nasrin')).toBe('working');
    expect(status('shamima')).toBe('scheduled');
    // Rubina has no schedule yet, so nobody calls her absent.
    expect(status('rubina')).toBe('off');
  });

  it('counts a night duty for the day it started', async () => {
    const night = await dayOf('roksana', '2026-11-16');
    expect(night).toMatchObject({ status: 'present', shift: { overnight: true } });
    expect(night.lastOut).toMatch(/^2026-11-17T06/);
    expect(night.workedMinutes).toBeGreaterThan(600);
  });

  it('closes holidays and weekends for everybody', async () => {
    const day = await ok(get('/hr/attendance/daily?date=2026-12-16&pageSize=100', anis));
    expect(day.items.every((row: { day: StaffDay }) => row.day.closed === 'holiday')).toBe(true);
    const friday = await dayOf('nasrin', '2026-11-13');
    expect(friday).toMatchObject({ status: 'off', closed: 'weekend' });
  });

  it('judges no day before the school began to record', async () => {
    const answer = await ok(
      get(`/hr/employees/${staffId('nasrin')}/attendance?month=2026-09`, anis),
    );
    expect(answer.summary).toMatchObject({ absentDays: 0, presentDays: 0 });
    expect(answer.summary.notRecordedDays).toBeGreaterThan(15);
  });

  it('refuses a filter nobody offered', async () => {
    for (const path of [
      '/hr/attendance/daily?date=2026-11-31',
      '/hr/attendance/daily?status=lost',
      '/hr/attendance/monthly?month=2026-13',
      '/hr/employees?status=maybe',
      '/hr/tasks?kind=x',
      '/hr/attendance/events?status=x',
    ]) {
      expect((await get(path, anis)).status, path).toBe(422);
    }
  });
});

describe('the inbox of the devices', () => {
  const today = (person: string) => dayOf(person, '2026-11-17');

  it('counts a good event at once', async () => {
    expect((await today('shamima')).firstIn).toBeNull();
    const answer = await ok(deliver(), 201);
    expect(answer).toMatchObject({ status: 'accepted', employee: { id: staffId('shamima') } });
    expect(await today('shamima')).toMatchObject({
      status: 'working',
      firstIn: '2026-11-17T10:40:00+06:00',
    });
  });

  it('counts the same delivery once, and refuses the same ID with other content', async () => {
    const eventId = 'GATE-77';
    await ok(deliver({ eventId }), 201);
    const before = await today('shamima');
    expect((await ok(deliver({ eventId }), 201)).status).toBe('duplicate');
    const other = { eventId, at: '2026-11-17T10:20:00+06:00' };
    expect((await ok(deliver(other), 201)).status).toBe('conflicting');
    // Another ID for the same finger at the same minute is no second arrival either.
    expect((await ok(deliver(), 201)).status).toBe('duplicate');
    expect(await today('shamima')).toEqual(before);
  });

  it.each([
    ['unknown_employee', { employeeRef: 'TCH-9999' }],
    ['unknown_employee', { employeeRef: 'STU-60412' }],
    ['unknown_employee', { employeeRef: 'TCH-3018' }],
    ['unknown_device', { deviceId: 'DEV-SOMEWHERE' }],
    ['wrong_school', { schoolRef: 'SCH-SHAPLA' }],
    ['invalid_time', { at: '2026-11-31T08:00:00+06:00' }],
    ['invalid_time', { at: 'this morning' }],
    ['invalid_time', { at: '2026-11-17T10:42:00' }],
    ['invalid_time', { at: '2026-11-17T10:41:30+06:00', sentAt: '2026-11-17T10:30:00+06:00' }],
    ['invalid_time', { at: '2025-01-01T10:41:30+06:00' }],
  ])('keeps but never counts: %s %o', async (status, more) => {
    const before = await today('shamima');
    expect((await ok(deliver(more), 201)).status).toBe(status);
    expect(await today('shamima')).toEqual(before);
  });

  it('reads a time from another zone as the same moment', async () => {
    const utc = { at: '2026-11-17T04:40:00Z', sentAt: '2026-11-17T04:41:00Z' };
    await ok(deliver(utc), 201);
    expect((await today('shamima')).firstIn).toBe('2026-11-17T10:40:00+06:00');
  });

  it('takes a late delivery for the day it belongs to, and marks it', async () => {
    const more = { at: '2026-11-16T12:00:00+06:00', direction: 'out' };
    const answer = await ok(deliver({ ...more, employeeRef: 'TCH-2041' }), 201);
    expect(answer).toMatchObject({ status: 'accepted', outOfOrder: true });
    const day = await dayOf('nasrin', '2026-11-16');
    expect(day.issues).toContain('out_of_order');
    expect((await today('nasrin')).issues).not.toContain('out_of_order');
  });

  it('holds an event of a wrong clock until somebody else decides, and never moves it', async () => {
    const early = { at: '2026-11-17T09:00:00+06:00', sentAt: '2026-11-17T09:00:00+06:00' };
    const held = await ok(deliver(early), 201);
    expect(held).toMatchObject({ status: 'clock_difference', differenceMinutes: -102 });
    expect((await today('shamima')).firstIn).toBeNull();
    const path = `/hr/attendance/events/${held.id}/decision`;
    const silent = await step(path, held.version, { decision: 'accepted', note: '' });
    expect(silent).toMatchObject({ status: 422, body: { fields: { note: 'required' } } });
    await ok(step(path, held.version, { decision: 'accepted', note: 'Seen at the gate' }));
    expect((await today('shamima')).firstIn).toBe('2026-11-17T09:00:00+06:00');
    const again = await changesNothing(() =>
      step(path, held.version + 1, { decision: 'dismissed', note: 'x' }),
    );
    expect(again.status).toBe(409);
  });

  it('refuses events and decisions about the own person', async () => {
    const own = await changesNothing(() => deliver({ employeeRef: 'HRM-1002' }));
    expect(own).toMatchObject({ status: 409, body: { fields: { employeeRef: 'own_record' } } });
  });

  it('shows every kind of trouble once in the demonstration', async () => {
    const { items } = await ok(get('/hr/attendance/events?date=2026-11-17&pageSize=100', anis));
    const seen = new Set(items.map((row: { status: string }) => row.status));
    for (const status of ['accepted', 'duplicate', 'conflicting', 'unknown_employee']) {
      expect(seen, status).toContain(status);
    }
    expect(seen).toContain('unknown_device');
    expect(seen).toContain('invalid_time');
    expect(items.some((row: { outOfOrder: boolean }) => row.outOfOrder)).toBe(true);
  });

  it('keeps nothing of a fingerprint', () => {
    const allowed = Object.keys(event());
    const [row] = records().staffEvents;
    expect(Object.keys(row!)).toEqual(expect.arrayContaining(allowed));
    expect(JSON.stringify(row)).not.toMatch(/finger|template|biometric|secret|token/i);
  });
});

describe('a correction', () => {
  const ask = (more: object = {}, caller = sadia) =>
    post('/me/staff/corrections', correction(more), caller);
  const pending = { date: '2026-11-12' };

  it('changes the day only after somebody else approved it', async () => {
    const row = records().staffCorrections.find(({ status }) => status === 'pending')!;
    const before = await dayOf('sadia', pending.date);
    expect(before).toMatchObject({
      status: 'incomplete',
      workedMinutes: 0,
      correctionWaiting: true,
    });
    const raw = JSON.stringify(records().staffEvents);
    const path = `/hr/attendance/corrections/${row.id}/decision`;
    const answer = await ok(step(path, row.version, { decision: 'approved', note: '' }));
    expect(answer).toMatchObject({
      status: 'approved',
      decidedBy: { en: 'Anisur Rahman' },
      before: { status: 'incomplete' },
      after: { status: 'present' },
    });
    const after = await dayOf('sadia', pending.date);
    expect(after.status).toBe('present');
    expect(after.workedMinutes).toBe(answer.after.workedMinutes);
    expect(after.punches.map((punch) => punch.source)).toEqual(['device', 'correction']);
    // The devices said what they said.
    expect(JSON.stringify(records().staffEvents)).toBe(raw);
    expect(records().audit[0]).toMatchObject({ action: 'decided', resource: 'staff_correction' });
  });

  it('can leave out a wrong punch, which stays visible', async () => {
    const wrong = { at: '2026-11-16T12:00:00+06:00', employeeRef: 'TCH-2067' };
    const extra = await ok(deliver(wrong), 201);
    expect((await dayOf('sadia', '2026-11-16')).issues).toContain('in_twice');
    const asked = await ok(ask({ additions: [], ignored: [extra.id] }), 201);
    const path = `/hr/attendance/corrections/${asked.id}/decision`;
    await ok(step(path, asked.version, { decision: 'approved', note: '' }));
    const day = await dayOf('sadia', '2026-11-16');
    expect(day.status).toBe('present');
    expect(day.punches.find((punch) => punch.id === extra.id)?.ignored).toBe(true);
  });

  it.each([
    [{ additions: [] }, 'additions', 'required'],
    [{ date: '2026-11-18' }, 'date', 'future'],
    [{ date: '2026-10-02' }, 'date', 'too_old'],
    [{ reason: ' ' }, 'reason', 'required'],
    [{ ignored: ['evt_nobody'] }, 'ignored.0', 'unknown'],
    [
      { additions: [{ time: '03:00', nextDay: false, direction: 'out' }] },
      'additions.0.time',
      'other_workday',
    ],
    // A second departure in a row, and an arrival nobody left after.
    [
      { additions: [{ time: '18:00', nextDay: false, direction: 'out' }] },
      'additions',
      'still_incomplete',
    ],
    [
      { additions: [{ time: '18:00', nextDay: false, direction: 'in' }] },
      'additions',
      'still_incomplete',
    ],
  ])('refuses %o', async (more, field, code) => {
    const answer = await changesNothing(() => ask(more));
    expect(answer).toMatchObject({ status: 422, body: { fields: { [field]: code } } });
  });

  it('waits once for one day', async () => {
    const answer = await changesNothing(() => ask(pending));
    expect(answer).toMatchObject({ status: 409, body: { fields: { date: 'already_waiting' } } });
  });

  it('is never decided by who asked or whom it is about', async () => {
    const mine = await ok(ask({ date: '2026-11-15', ...leaveOneOut() }, anis), 201);
    const path = (id: string) => `/hr/attendance/corrections/${id}/decision`;
    const yes = { decision: 'approved', note: '' };
    const self = await changesNothing(() => step(path(mine.id), mine.version, yes, anis));
    expect(self).toMatchObject({ status: 409, body: { fields: { decision: 'self' } } });
    // Asked for somebody else: still a third person decides.
    const other = await ok(
      post(
        '/hr/attendance/corrections',
        { ...correction({ date: '2026-11-15', ...leaveOneOut() }), employeeId: staffId('farhana') },
        anis,
      ),
      201,
    );
    expect((await step(path(other.id), other.version, yes, anis)).status).toBe(409);
    expect((await step(path(other.id), other.version, yes, farhana)).status).toBe(409);
    await ok(step(path(other.id), other.version, yes, mahbub));
  });

  it('is refused to people who only work here', async () => {
    const row = records().staffCorrections.find(({ status }) => status === 'pending')!;
    const path = `/hr/attendance/corrections/${row.id}/decision`;
    for (const caller of [nasrin, sadia, { account: 'usr_jahangir' }, { account: 'usr_tahmid' }]) {
      const answer = await changesNothing(() =>
        step(path, row.version, { decision: 'approved', note: '' }, caller),
      );
      expect(answer.status, caller.account).toBe(403);
    }
  });

  it('is looked at again when another punch came meanwhile', async () => {
    const row = records().staffCorrections.find(({ status }) => status === 'pending')!;
    const late = { employeeRef: 'TCH-2067', at: '2026-11-12T14:33:00+06:00', direction: 'out' };
    await ok(deliver(late), 201);
    const answer = await changesNothing(() =>
      step(`/hr/attendance/corrections/${row.id}/decision`, row.version, {
        decision: 'approved',
        note: '',
      }),
    );
    expect(answer.body.fields).toEqual({ decision: 'day_changed' });
  });

  it('can be taken back only by its own person', async () => {
    const row = records().staffCorrections.find(({ status }) => status === 'pending')!;
    const path = `/me/staff/corrections/${row.id}/cancellation`;
    const other = await changesNothing(() => step(path, row.version, { reason: '' }, nasrin));
    expect(other.status).toBe(404);
    const done = await ok(step(path, row.version, { reason: '' }, sadia));
    expect(done.status).toBe('cancelled');
  });
});

/** Lunch, which makes a valid sequence out of any full day. */
const leaveOneOut = () => ({
  additions: [
    { time: '12:30', nextDay: false, direction: 'out' },
    { time: '13:10', nextDay: false, direction: 'in' },
  ],
});

describe('leave', () => {
  const casual = 'lvt_rajarbag_casual';
  const leave = (more: object = {}) => ({
    typeId: casual,
    from: '2026-11-24',
    to: '2026-11-29',
    reason: 'Family',
    submissionKey: key(),
    ...more,
  });
  const ask = (more: object = {}, caller = nasrin) => post('/me/staff/leave', leave(more), caller);
  const decide = (row: { id: string; version: number }, decision: string, caller = anis) =>
    step(`/hr/leave/requests/${row.id}/decision`, row.version, { decision, note: 'ok' }, caller);

  it('counts only days with a duty, and shows in the attendance once approved', async () => {
    const row = await ok(ask(), 201);
    // Tuesday to Sunday, without Friday and Saturday.
    expect(row).toMatchObject({ days: 4, status: 'pending' });
    clock.now = '2026-11-25T18:00:00+06:00';
    expect((await dayOf('nasrin', '2026-11-24')).status).toBe('absent');
    await ok(decide(row, 'approved'));
    expect(await dayOf('nasrin', '2026-11-24')).toMatchObject({
      status: 'on_leave',
      leave: { en: 'Casual leave' },
    });
    const { balances } = await ok(get('/me/staff/leave', nasrin));
    expect(balances[0]).toMatchObject({ takenDays: 4, remainingDays: 6 });
  });

  it.each([
    [{ to: '2026-11-23' }, 422, 'to', 'before_start'],
    [{ to: '2027-01-03' }, 422, 'to', 'one_year'],
    [{ from: '2026-11-27', to: '2026-11-28' }, 422, 'from', 'no_duty_days'],
    [{ from: '2026-11-22', to: '2026-12-10' }, 422, 'typeId', 'leave_used_up'],
    [{ typeId: 'lvt_shapla_casual' }, 422, 'typeId', 'unknown'],
    [{ from: '2026-08-01' }, 422, 'from', 'too_old'],
  ])('refuses %o', async (more, status, field, code) => {
    const answer = await changesNothing(() => ask(more));
    expect(answer).toMatchObject({ status, body: { fields: { [field]: code } } });
  });

  it('may not overlap with another request that still stands', async () => {
    const answer = await changesNothing(() => ask({ from: '2026-11-24' }, habibur));
    expect(answer).toMatchObject({ status: 409, body: { fields: { from: 'leave_overlap' } } });
    const row = records().staffLeaves.find(({ status }) => status === 'pending')!;
    await ok(decide(row, 'rejected'));
    await ok(ask({ from: '2026-11-24' }, habibur), 201);
  });

  it('is never approved by the person who asked', async () => {
    const own = await ok(ask({}, anis), 201);
    const self = await changesNothing(() => decide(own, 'approved'));
    expect(self).toMatchObject({ status: 409, body: { fields: { decision: 'self' } } });
    expect((await ok(decide(own, 'approved', farhana))).status).toBe('approved');
    const boss = await ok(ask({}, mahbub), 201);
    expect((await changesNothing(() => decide(boss, 'approved', mahbub))).status).toBe(409);
  });

  it('ends early only before it begins', async () => {
    const row = await ok(decide(await ok(ask(), 201), 'approved'));
    const path = `/me/staff/leave/${row.id}/cancellation`;
    expect((await step(path, row.version, { reason: '' }, golam)).status).toBe(404);
    const begun = records().staffLeaves.find(({ memberId }) => memberId === staffId('sadia'))!;
    const late = await changesNothing(() =>
      step(`/me/staff/leave/${begun.id}/cancellation`, begun.version, { reason: '' }, sadia),
    );
    expect(late.body.fields).toEqual({ status: 'already_begun' });
    await ok(step(path, row.version, { reason: 'Not needed' }, nasrin));
    const { balances } = await ok(get('/me/staff/leave', nasrin));
    expect(balances[0].remainingDays).toBe(10);
  });
});

describe('employment and duties', () => {
  const input = async (person: string, more: object = {}) => {
    const { version, title, department, contacts } = await employeeOf(person);
    return {
      version,
      title,
      department,
      contacts,
      employmentType: 'permanent',
      employmentStatus: 'active',
      joinedOn: '2024-01-01',
      endedOn: null,
      reason: '',
      submissionKey: key(),
      ...more,
    };
  };
  const path = (person: string) => `/hr/employees/${staffId(person)}`;

  it('completes a member who had no details, without a second person', async () => {
    const people = records().members.length;
    const body = await input('rubina', { title: { en: 'Admissions lead', bn: 'ভর্তি প্রধান' } });
    const answer = await ok(put(path('rubina'), body, anis));
    expect(answer).toMatchObject({ complete: true, joinedOn: '2024-01-01' });
    expect(records().members).toHaveLength(people);
    // The members of the administration are the same people, so they follow.
    const member = records().members.find(({ id }) => id === staffId('rubina'))!;
    expect(member.title.en).toBe('Admissions lead');
    expect(member.institutionalId).toBe('ADM-1021');
  });

  it('refuses the own record, an old version and dates that make no sense', async () => {
    const own = await changesNothing(async () => put(path('anis'), await input('anis'), anis));
    expect(own).toMatchObject({ status: 409, body: { fields: { record: 'own_record' } } });
    const old = await input('golam');
    await ok(put(path('golam'), old, anis));
    const second = { ...old, submissionKey: key() };
    const stale = await changesNothing(() => put(path('golam'), second, anis));
    expect(stale.body.code).toBe('stale_record');
    for (const [more, field, code] of [
      [{ employmentStatus: 'ended' }, 'endedOn', 'required'],
      [{ employmentStatus: 'ended', endedOn: '2023-01-01' }, 'endedOn', 'before_start'],
      [{ endedOn: '2026-01-01' }, 'endedOn', 'not_ended'],
    ] as const) {
      const body = await input('golam', more);
      const answer = await changesNothing(() => put(path('golam'), body, anis));
      expect(answer).toMatchObject({ status: 422, body: { fields: { [field]: code } } });
    }
  });

  const schedule = (person: string, days: object[], from = '2026-11-18') =>
    employeeOf(person).then(({ version }) =>
      step(`${path(person)}/schedules`, version, { from, days, note: '' }),
    );
  const duty = (weekday: number, startsAt: string, endsAt: string) => ({
    weekday,
    startsAt,
    endsAt,
  });

  it('starts a new schedule from a day on and keeps the old days', async () => {
    const old = await dayOf('nasrin', '2026-11-16');
    await ok(schedule('nasrin', [duty(3, '10:00', '15:00')]));
    expect(await dayOf('nasrin', '2026-11-16')).toEqual(old);
    const { upcoming } = await ok(get('/me/staff', nasrin));
    expect(upcoming[1].shift.startsAt).toBe('2026-11-18T10:00:00+06:00');
    expect(upcoming[2].shift).toBeNull();
  });

  it.each([
    [[duty(1, '09:00', '09:00')], 'days.0.endsAt', 'long_duty'],
    [[duty(1, '09:00', '12:00'), duty(1, '13:00', '15:00')], 'days.1.weekday', 'twice'],
    [[duty(1, '20:00', '08:00'), duty(2, '07:00', '12:00')], 'days', 'duty_overlap'],
    [[], 'days', 'required'],
  ])('refuses the schedule %o', async (days, field, code) => {
    const answer = await changesNothing(() => schedule('nasrin', days));
    expect(answer).toMatchObject({ status: 422, body: { fields: { [field]: code } } });
  });

  it('follows a task from the office to its end', async () => {
    const task = await ok(
      post(
        '/hr/tasks',
        {
          employeeId: staffId('nasrin'),
          kind: 'task',
          title: { en: 'Books', bn: 'বই' },
          details: '',
          from: '2026-11-17',
          until: '2026-11-20',
          submissionKey: key(),
        },
        anis,
      ),
      201,
    );
    const own = `/me/staff/tasks/${task.id}/status`;
    const move = (version: number, status: string, caller = nasrin) =>
      step(own, version, { status, note: '' }, caller);
    expect((await move(1, 'done', golam)).status).toBe(404);
    expect((await move(1, 'cancelled')).status).toBe(409);
    await ok(move(1, 'in_progress'));
    const done = await ok(move(2, 'done'));
    expect(done.history.map((row: { action: string }) => row.action)).toEqual([
      'completed',
      'started',
      'created',
    ]);
  });

  it('changes the rules from a day on', async () => {
    const rules = {
      from: '2026-11-18',
      graceMinutes: 0,
      clockDifferenceMinutes: 5,
      correctionDays: 10,
      unpaidDayDivisor: 26,
      latesPerDay: 3,
      reason: 'New term',
      submissionKey: key(),
    };
    const before = await dayOf('delwar', '2026-11-10');
    const answer = await ok(post('/hr/policy', rules, anis), 201);
    expect(answer.current.graceMinutes).toBe(10);
    expect(await dayOf('delwar', '2026-11-10')).toEqual(before);
    const past = { ...rules, from: '2026-11-01', submissionKey: key() };
    expect((await changesNothing(() => post('/hr/policy', past, anis))).status).toBe(422);
  });
});
