// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { PeriodTemplate, PeriodTemplateInput } from '@/api/types';
import { today } from '@/mocks/clock';
import { findConflicts, isHistory, ownWindow } from '@/mocks/rules/scheduling';
import { daysBetween, timesOverlap, weekdaysFrom, weekStart } from '@/shared/school-time';
import { setUpMockApi } from './mock-api';
import {
  admin,
  assistant,
  change,
  codes,
  data,
  delegate,
  delwar,
  draftFor,
  filled,
  get,
  golam,
  nasrin,
  post,
  put,
  refused,
  remove,
  rowOf,
  saveEntries,
  student,
  timetable,
} from './phase-03';

setUpMockApi();

const template = (more: Partial<PeriodTemplateInput> = {}): PeriodTemplateInput => ({
  name: { en: 'New periods', bn: 'নতুন পিরিয়ড' },
  yearId: 'year-2027',
  shiftId: 'morning',
  campusId: null,
  days: [
    {
      weekdays: [0, 1, 2, 3, 4],
      periods: [
        ['a', 'assembly', null, '08:00', '08:15'],
        ['p1', 'lesson', 1, '08:15', '09:00'],
        ['b', 'break', null, '09:00', '09:20'],
        ['p2', 'lesson', 2, '09:20', '10:05'],
      ].map(([id, kind, number, startsAt, endsAt]) => ({
        id,
        kind,
        number,
        startsAt,
        endsAt,
        name: { en: String(id), bn: String(id) },
      })),
    },
  ] as PeriodTemplateInput['days'],
  ...more,
});

describe('times of the school day', () => {
  it('compares real times, and lets one lesson begin as another ends', () => {
    const time = (startsAt: string, endsAt: string) => ({ startsAt, endsAt });
    expect(timesOverlap(time('10:15', '10:55'), time('10:55', '11:25'))).toBe(false);
    expect(timesOverlap(time('10:15', '10:56'), time('10:55', '11:25'))).toBe(true);
    expect(timesOverlap(time('08:00', '13:00'), time('10:00', '10:05'))).toBe(true);
  });

  it('starts the week where the school does', () => {
    expect(weekStart('2026-11-17', 0)).toBe('2026-11-15');
    expect(weekStart('2026-11-17', 6)).toBe('2026-11-14');
    expect(weekdaysFrom(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
    expect(daysBetween('2026-12-30', '2027-01-02')).toHaveLength(4);
  });
});

describe('period templates', () => {
  it('saves different lengths, an assembly and a break, and starts unlocked', async () => {
    const answer = await post('/period-templates', template());
    expect(answer.status).toBe(201);
    expect(answer.body).toMatchObject({ version: 1, uses: 0, locked: false });
  });

  type Break = (input: PeriodTemplateInput) => void;
  const day = (input: PeriodTemplateInput) => input.days[0]!;
  it.each<[string, Break, string, string]>([
    [
      'an end before its start',
      (t) => (day(t).periods[1]!.endsAt = '08:10'),
      'days.0.periods.1.endsAt',
      'time_range',
    ],
    [
      'two periods at once',
      (t) => (day(t).periods[3]!.startsAt = '09:10'),
      'days.0.periods.3.startsAt',
      'overlap',
    ],
    [
      'a time outside the shift',
      (t) => (day(t).periods[3]!.endsAt = '15:00'),
      'days.0.periods.3.endsAt',
      'outside_shift',
    ],
    [
      'the same number twice',
      (t) => (day(t).periods[3]!.number = 1),
      'days.0.periods.3.number',
      'duplicate',
    ],
    ['a weekend day', (t) => (day(t).weekdays = [4, 5]), 'days.0.weekdays', 'weekend'],
    [
      'a day in two groups',
      (t) => t.days.push({ ...day(t), weekdays: [4] }),
      'days.1.weekdays',
      'day_taken',
    ],
  ])('refuses %s', async (_, edit, field, code) => {
    const input = structuredClone(template());
    edit(input);
    const { body } = await refused(() => post('/period-templates', input));
    expect(body.fields?.[field]).toBe(code);
  });

  it('refuses a closed year, an archived shift and a name that exists', async () => {
    const closed = await refused(() =>
      post('/period-templates', template({ yearId: 'year-2025' })),
    );
    expect(closed.body.fields).toMatchObject({ yearId: 'closed' });
    const twice = template({ yearId: 'year-2026', name: { en: 'Morning periods', bn: 'নতুন' } });
    await refused(() => post('/period-templates', twice), 409);
    change((all) => {
      all.shifts.find((row) => row.id === 'morning')!.status = 'archived';
    });
    const { body } = await refused(() => post('/period-templates', template()));
    expect(body.fields?.shiftId).toBeTruthy();
  });

  it('follows the weekend of the institution, not a fixed week', async () => {
    change((all) => {
      all.settings.preferences.weekend = [0];
    });
    const input = template();
    input.days[0]!.weekdays = [1, 5, 6];
    expect((await post('/period-templates', input)).status).toBe(201);
    input.days[0]!.weekdays = [0];
    input.name = { en: 'Other', bn: 'অন্য' };
    expect((await refused(() => post('/period-templates', input))).body.fields).toMatchObject({
      'days.0.weekdays': 'weekend',
    });
  });

  it('keeps the periods of a published routine as they were', async () => {
    const rows: PeriodTemplate[] = (await get('/period-templates')).body;
    const used = rows.find((row) => row.id === 'periods-morning-2026')!;
    expect(used.locked).toBe(true);
    await refused(() => put(`/period-templates/${used.id}`, used), 409);
    await refused(
      () => post(`/period-templates/${used.id}/status`, { status: 'archived', version: 1 }),
      409,
    );
  });

  it('refuses a stale version', async () => {
    const { body } = await post('/period-templates', template());
    await refused(() => put(`/period-templates/${body.id}`, { ...template(), version: 9 }), 409);
  });
});

describe('needs, settings and availability', () => {
  it('keeps the required lessons apart from the recommended ones', async () => {
    const need = { version: 1, requiredPeriods: 4, recommendedPeriods: 3 };
    const { body } = await refused(() => put('/weekly-needs/map-physics-c9', need));
    expect(body.fields).toEqual({ recommendedPeriods: 'below_required' });
    const saved = await put('/weekly-needs/map-physics-c9', { ...need, recommendedPeriods: 5 });
    expect(saved.body).toMatchObject({ version: 2, requiredPeriods: 4, recommendedPeriods: 5 });
    await refused(() => put('/weekly-needs/map-physics-c9', need), 409);
  });

  it('marks the starting policy as an example until the school saves its own', async () => {
    const { body } = await get('/scheduling-settings');
    expect(body.sample).toBe(true);
    await refused(() => put('/scheduling-settings', { ...body, maxLessonsPerDay: 0 }), 422);
    expect((await put('/scheduling-settings', body)).body).toMatchObject({
      sample: false,
      version: 2,
    });
  });

  it('records when a teacher or a room cannot be used, once for each time', async () => {
    const limit = {
      kind: 'teacher',
      recordId: 'usr_nasrin',
      weekday: 1,
      startsAt: '08:00',
      endsAt: '09:00',
      strength: 'blocked',
      reason: 'Family matter',
    };
    const added = await post('/availability', limit);
    expect(added.status).toBe(201);
    await refused(() => post('/availability', { ...limit, startsAt: '08:30' }));
    await refused(() => post('/availability', { ...limit, recordId: 'usr_tahmid' }), 422);
    expect((await remove(`/availability/${added.body.id}`)).status).toBe(204);
  });

  it('keeps the reason of an absence with the office', async () => {
    await refused(() => get('/availability', nasrin), 403);
    const { body } = await get('/availability', assistant);
    for (const row of body) expect(row.reason).toBeNull();
    expect((await get('/availability', admin)).body[0].reason).toBeTruthy();
  });

  it('leaves settings and periods to whoever manages the whole school', async () => {
    const settings = (await get('/scheduling-settings')).body;
    await refused(() => put('/scheduling-settings', settings, assistant), 403);
    await refused(() => post('/period-templates', template(), assistant), 403);
    await refused(() => put('/weekly-needs/map-physics-c9', { version: 1 }, assistant));
    await refused(() => get('/period-templates', student), 403);
  });
});

describe('the example routines', () => {
  it('pass the very rules that publishing asks for', () => {
    const all = data();
    const running = all.timetables.filter(
      (row) => row.status === 'published' && !isHistory(all, row),
    );
    expect(running).toHaveLength(6);
    for (const row of running) {
      const found = findConflicts(all, row, { window: ownWindow(all, row, today()) });
      expect(found.filter((item) => item.severity === 'blocking')).toEqual([]);
    }
  });

  it('agree with the overview about who is free this period', async () => {
    const { body } = await get('/schedule?from=2026-11-17&to=2026-11-17');
    const busy = body.days[0].lessons
      .filter((row: { startsAt: string; endsAt: string }) =>
        timesOverlap(row, { startsAt: '10:15', endsAt: '10:55' }),
      )
      .map((row: { teacher: { id: string } }) => row.teacher.id);
    expect(busy).toContain('usr_delwar');
    for (const free of ['nasrin', 'golam', 'sadia', 'habibur']) {
      expect(busy).not.toContain(`usr_${free}`);
    }
  });
});

describe('what the check finds', () => {
  const check = (view: { id: string; templateId: string }, entries: object[]) =>
    post('/timetables/check', { timetableId: view.id, templateId: view.templateId, entries });
  const lesson = (more: object = {}) => ({
    id: 'x1',
    weekday: 0,
    periodId: 'p1',
    subjectId: 'english',
    teacherId: 'usr_shamima',
    roomId: 'room-304',
    ...more,
  });

  it('finds the teacher who is already in another class, and names it', async () => {
    const view = await timetable('routine-c11-a-1');
    const clash = view.conflicts.find((item) => item.code === 'teacher_overlap')!;
    expect(clash.severity).toBe('blocking');
    expect(clash.entryIds).toEqual(['c11-a-1']);
    expect(clash.other?.section.en).toContain('9');
  });

  it('compares real times between shifts whose periods have other numbers', async () => {
    // The day shift begins at 12:40, while the sixth morning period still runs.
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const other = rowOf('routine-c9-a-1').entries.find(
      (row) => row.periodId === 'p6' && row.teacherId,
    )!;
    const entry = lesson({ weekday: other.weekday, teacherId: other.teacherId, roomId: null });
    expect(codes((await check(draft, [entry])).body)).toContain('teacher_overlap');
  });

  it('finds two lessons at once, a taken room and a room that is too small', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const both = [lesson(), lesson({ id: 'x2', subjectId: 'bangla' })];
    expect(codes((await check(draft, both)).body, 'blocking')).toContain('section_overlap');

    const taken = rowOf('routine-c9-a-1').entries.find((row) => row.periodId === 'p6')!;
    const same = lesson({ weekday: taken.weekday, roomId: taken.roomId });
    expect(codes((await check(draft, [same])).body, 'blocking')).toContain('room_overlap');

    change((all) => {
      all.rooms.find((row) => row.id === 'room-304')!.capacity = 2;
    });
    expect(codes((await check(draft, [lesson()])).body)).toContain('room_too_small');
  });

  it('finds a teacher without the subject, an unavailable one and one who left', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const wrong = await check(draft, [lesson({ teacherId: 'usr_golam' })]);
    expect(codes(wrong.body, 'blocking')).toContain('teacher_not_assigned');
    change((all) => {
      all.availability.push({
        id: 'lim',
        kind: 'teacher',
        recordId: 'usr_shamima',
        weekday: 0,
        startsAt: '12:00',
        endsAt: '13:00',
        strength: 'blocked',
        reason: '',
      });
    });
    const away = await check(draft, [lesson()]);
    expect(codes(away.body, 'blocking')).toContain('teacher_unavailable');
    change((all) => {
      all.members.find((row) => row.userId === 'usr_shamima')!.status = 'suspended';
    });
    expect(codes((await check(draft, [lesson()])).body, 'blocking')).toContain('teacher_inactive');
  });

  it('finds a lesson in the break and on a day without school', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const pause = await check(draft, [lesson({ periodId: 'break' })]);
    expect(codes(pause.body, 'blocking')).toContain('break_period');
    const weekend = await check(draft, [lesson({ weekday: 5 })]);
    expect(codes(weekend.body, 'blocking')).toContain('no_school_day');
  });

  it('counts required lessons as blocking and the recommended load as a warning', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const none = await check(draft, []);
    expect(codes(none.body, 'blocking')).toContain('too_few_periods');
    change((all) => {
      all.scheduling.maxLessonsPerDay = 1;
    });
    const two = [lesson(), lesson({ id: 'x2', periodId: 'p2' })];
    const busy = (await check(draft, two)).body.conflicts.find(
      (item: { code: string }) => item.code === 'too_many_in_day',
    );
    expect(busy).toMatchObject({ severity: 'warning', limit: 1 });
    expect(busy.count).toBeGreaterThanOrEqual(2);
  });

  it('refuses records that do not exist, without saying more', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    await refused(() => check(draft, [lesson({ teacherId: 'usr_nobody' })]), 422);
    await refused(() => check({ ...draft, id: 'routine-none' }, []), 404);
  });

  it('suggests the same checked lessons every time', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    const ask = () =>
      post('/timetables/suggestions', {
        timetableId: draft.id,
        templateId: draft.templateId,
        entries: [],
      });
    const [first, second] = [await ask(), await ask()];
    expect(first.body.length).toBeGreaterThan(10);
    expect(second.body).toEqual(first.body);
    expect((await filled(draft)).blocking).toBe(0);
  });

  it('says that a teacher is taken without naming a class outside the scope', async () => {
    // Someone who prepares routines for one class of the day shift only.
    await delegate('kamrul', { kind: 'classes', classIds: ['c8'] }, [
      'timetables.view',
      'timetables.manage',
    ]);
    const kamrul = { account: 'usr_kamrul' };
    const draft = await draftFor('c8-c', 'periods-day-2026', kamrul);
    const other = rowOf('routine-c9-a-1').entries.find((row) => row.periodId === 'p6')!;
    const saved = await saveEntries(
      draft,
      [lesson({ weekday: other.weekday, teacherId: other.teacherId }) as never],
      kamrul,
    );
    const clash = saved.conflicts.find((item) => item.code === 'teacher_overlap')!;
    expect(clash.severity).toBe('blocking');
    expect(clash.other).toBeNull();
    expect(JSON.stringify(saved.conflicts)).not.toContain('routine-c9');
    const taken = await get(`/timetables/${draft.id}/occupancy`, kamrul);
    expect(JSON.stringify(taken.body)).not.toMatch(/c9|section|subject/);
  });

  it('shows a teacher only what is published for their own classes', async () => {
    const ids = async (caller: object) =>
      (await get('/timetables?pageSize=50', caller)).body.items.map(
        (row: { id: string }) => row.id,
      );
    expect(await ids(golam)).not.toContain('routine-c11-a-1');
    expect(await ids(delwar)).toContain('routine-c10-a-1');
    expect(await ids(delwar)).not.toContain('routine-c8-a-1');
    await refused(() => get('/timetables/routine-c11-a-1', golam), 404);
    await refused(() => get('/timetables/routine-c8-a-1', delwar), 404);
    await refused(() => get('/timetables', student), 403);
  });
});
