// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AccessRequest, Scope } from '@/api/types';
import { clock } from '@/mocks/clock';
import { changeDataset, readDataset } from '@/mocks/data/store';
import { isCalendarDay } from '@/shared/calendar-day';
import { call, put, read, remove, send, setUpMockApi, type Caller, testBrowser } from './mock-api';

/** Regression tests for the independent review of Phase 01. */
setUpMockApi();

const admin = { account: 'usr_farhana' };
const deputy = { account: 'usr_lutfor' };
const name = (value: string) => ({ en: value, bn: `${value} বাংলা` });
const saved = (tenant = 'rajarbag') => JSON.stringify(readDataset(testBrowser, tenant));
const answerOf = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});

/** Sends something that must be refused, and proves that nothing at all was saved. */
async function refused(request: () => Promise<Response>) {
  const before = ['rajarbag', 'shapla', 'meghna'].map(saved);
  const answer = await answerOf(await request());
  expect(answer.status).toBeGreaterThanOrEqual(400);
  expect(['rajarbag', 'shapla', 'meghna'].map(saved)).toEqual(before);
  return answer;
}

interface Plan {
  id: string;
  subjectId: string;
  sectionIds: string[];
  teachers: { sectionId: string; teacherId: string }[];
}
interface Section {
  id: string;
  shiftId: string;
}

describe('a subject plan shows only the caller’s part of the school', () => {
  const plans = async (caller: Caller): Promise<Plan[]> =>
    (await read('/academics/subject-mappings?pageSize=100', caller)).items;
  const sectionsNamed = (plan: Plan) => [
    ...plan.sectionIds,
    ...plan.teachers.map((item) => item.sectionId),
  ];
  const shiftOf = () =>
    new Map(readDataset(testBrowser, 'rajarbag').sections.map((row) => [row.id, row.shiftId]));
  /** A plan that names one section of each shift. */
  const nameBothShifts = () =>
    changeDataset(testBrowser, 'rajarbag', (data) => {
      const plan = data.mappings.find((row) => row.id === 'map-mathematics-c9')!;
      plan.sectionIds = ['c9-a', 'c9-c'];
      plan.teachers = [
        { sectionId: 'c9-a', teacherId: 'usr_nasrin' },
        { sectionId: 'c9-c', teacherId: 'usr_habibur' },
      ];
    });

  it('in the list, for sections and for teachers', async () => {
    nameBothShifts();
    const shifts = shiftOf();
    expect([shifts.get('c9-a'), shifts.get('c9-c')]).toEqual(['morning', 'day']);
    const rows = await plans(deputy);
    expect(rows.length).toBeGreaterThan(0);
    for (const id of rows.flatMap(sectionsNamed)) expect(shifts.get(id)).toBe('day');
    expect(rows.find((row) => row.id === 'map-mathematics-c9')).toMatchObject({
      sectionIds: ['c9-c'],
      teachers: [{ sectionId: 'c9-c', teacherId: 'usr_habibur' }],
    });
  });

  it('on its own address too, and nothing is hidden from the whole school’s administrator', async () => {
    nameBothShifts();
    const path = '/academics/subject-mappings/map-mathematics-c9';
    expect(await read(path, deputy)).toMatchObject({
      sectionIds: ['c9-c'],
      teachers: [{ sectionId: 'c9-c', teacherId: 'usr_habibur' }],
    });
    const whole: Plan = await read(path, admin);
    expect(whole.sectionIds).toEqual(['c9-a', 'c9-c']);
    expect(whole.teachers).toHaveLength(2);
  });

  it('for a subject teacher, down to their own subject and sections', async () => {
    const own = new Set(['c9-a', 'c9-b', 'c10-a']);
    const mathematics = (await plans({ account: 'usr_nasrin' })).filter(
      (row) => row.subjectId === 'mathematics',
    );
    expect(mathematics.length).toBeGreaterThan(0);
    for (const id of mathematics.flatMap(sectionsNamed)) expect(own.has(id)).toBe(true);
  });

  it('and a partly hidden plan cannot be saved back without its hidden half', async () => {
    nameBothShifts();
    await send(
      '/access/assignments',
      {
        memberId: 'mbr_rajarbag_anis',
        role: 'delegated_admin',
        scope: { kind: 'shift', shift: 'day' },
        permissions: ['academics.view', 'academics.manage'],
        endsOn: '2026-12-31',
      },
      admin,
    );
    const anis = { account: 'usr_anis' };
    const path = '/academics/subject-mappings/map-mathematics-c9';
    const seen = await read(path, anis);
    expect(seen.sectionIds).toEqual(['c9-c']);
    expect((await refused(() => put(path, seen, anis))).status).toBe(403);
  });

  it('is whole for someone who may change all of it, so saving never drops a part', async () => {
    nameBothShifts();
    for (const [scope, permission] of [
      [{ kind: 'shift', shift: 'day' }, 'academics.view'],
      [{ kind: 'institution' }, 'academics.manage'],
    ]) {
      const given = await send(
        '/access/assignments',
        {
          memberId: 'mbr_rajarbag_anis',
          role: 'delegated_admin',
          scope,
          permissions: [permission],
          endsOn: '2026-12-31',
        },
        admin,
      );
      expect(given.status).toBe(201);
    }
    const anis = { account: 'usr_anis' };
    const path = '/academics/subject-mappings/map-mathematics-c9';
    const seen = await read(path, anis);
    expect((await put(path, { ...seen, requirement: 'optional' }, anis)).status).toBe(200);
    expect(await read(path, admin)).toMatchObject({
      requirement: 'optional',
      sectionIds: ['c9-a', 'c9-c'],
      teachers: [{ sectionId: 'c9-a' }, { sectionId: 'c9-c' }],
    });
  });

  it('in the lookup lists, even with a whole-school calendar permission', async () => {
    const delegate = (scope: Scope, permissions: AccessRequest['permissions']) =>
      send(
        '/access/assignments',
        {
          memberId: 'mbr_rajarbag_lutfor',
          role: 'delegated_admin',
          scope,
          permissions,
          endsOn: '2026-12-31',
        },
        admin,
      );
    expect((await delegate({ kind: 'institution' }, ['calendar.view'])).status).toBe(201);
    const { sections } = await read('/academics/reference', deputy);
    expect(sections.length).toBeGreaterThan(0);
    expect(new Set(sections.map((row: Section) => row.shiftId))).toEqual(new Set(['day']));
  });

  it('in what uses a section, where people’s access stays with those who may read it', async () => {
    await send(
      '/access/assignments',
      {
        memberId: 'mbr_rajarbag_anis',
        role: 'class_teacher',
        scope: { kind: 'sections', sectionIds: ['c9-c'] },
      },
      admin,
    );
    const uses = async (caller: Caller) =>
      (await read('/dependencies?resource=section&id=c9-c', caller)).map(
        (item: { resource: string }) => item.resource,
      );
    expect(await uses(admin)).toContain('assignment');
    expect(await uses(deputy)).not.toContain('assignment');
    const count = async (caller: Caller) =>
      (await read('/academics/sections/c9-c', caller)).dependents;
    expect(await count(deputy)).toBe((await uses(deputy)).length);
    expect(await count(admin)).toBe((await uses(admin)).length);
  });
});

describe('who holds access is told only to those who may read every account', () => {
  const anis = { account: 'usr_anis' };
  const give = async (scope: Scope, permissions: AccessRequest['permissions']) => {
    const given = await send(
      '/access/assignments',
      {
        memberId: 'mbr_rajarbag_anis',
        role: 'delegated_admin',
        scope,
        permissions,
        endsOn: '2026-12-31',
      },
      admin,
    );
    expect(given.status).toBe(201);
  };
  /** One record of each kind that a role can be limited to, each with a role limited to it. */
  const records = [
    ['campus', 'campus-main', '/campuses', { kind: 'campus', campusId: 'campus-main' }],
    ['academic_year', 'year-2026', '/academics/years', { kind: 'year', yearId: 'year-2026' }],
    ['shift', 'day', '/academics/shifts', { kind: 'shift', shift: 'day' }],
    ['class', 'c9', '/academics/classes', { kind: 'classes', classIds: ['c9'] }],
    ['section', 'c9-c', '/academics/sections', { kind: 'sections', sectionIds: ['c9-c'] }],
    [
      'subject',
      'mathematics',
      '/academics/subjects',
      { kind: 'subject', subjectId: 'mathematics', sectionIds: ['c9-c'] },
    ],
  ] as const;
  const limitRoles = () =>
    changeDataset(testBrowser, 'rajarbag', (data) => {
      for (const [resource, , , scope] of records) {
        data.assignments.push({
          ...data.assignments[0]!,
          id: `asg_limited_${resource}`,
          memberId: 'mbr_rajarbag_selina',
          scope: structuredClone(scope) as Scope,
        });
      }
    });
  const uses = (resource: string, id: string, caller: Caller) =>
    call(`/dependencies?resource=${resource}&id=${id}`, caller);

  it.each(records)(
    'for a %s, not to an academic-only administrator',
    async (resource, id, path) => {
      limitRoles();
      await give({ kind: 'institution' }, [
        'academics.view',
        'academics.manage',
        'settings.view',
        'calendar.view',
      ]);
      const answer = await answerOf(await uses(resource, id, anis));
      expect(answer.status).toBe(200);
      expect(answer.body.map((item: { resource: string }) => item.resource)).not.toContain(
        'assignment',
      );
      expect(JSON.stringify(answer.body)).not.toMatch(/asg_|Selina/);
      // The rest of the list stays whole, and the number beside the record agrees with it.
      const whole = (await answerOf(await uses(resource, id, admin))).body;
      expect(whole.map((item: { id: string }) => item.id)).toContain(`asg_limited_${resource}`);
      // Admissions, enrollments, routines, syllabuses, plans and assets have permissions of their own,
      // so they are left out as well.
      const kept = [
        'assignment',
        'admission_cycle',
        'enrollment',
        'period_template',
        'timetable',
        'curriculum',
        'lesson_plan',
        'homework',
        'cover',
        'asset',
      ];
      expect(answer.body).toEqual(
        whole.filter((item: { resource: string }) => !kept.includes(item.resource)),
      );
      expect((await read(`${path}/${id}`, anis)).dependents).toBe(answer.body.length);
    },
  );

  it('nor to someone who may read accounts in only one part of the school', async () => {
    limitRoles();
    await give({ kind: 'institution' }, ['academics.view']);
    changeDataset(testBrowser, 'rajarbag', (data) => {
      data.assignments.push({
        ...data.assignments[0]!,
        id: 'asg_deputy',
        memberId: 'mbr_rajarbag_anis',
        role: 'assistant_head',
        scope: { kind: 'shift', shift: 'day' },
      });
    });
    expect(JSON.stringify((await answerOf(await uses('shift', 'day', anis))).body)).not.toMatch(
      /asg_/,
    );
  });

  it('but to someone who holds both permissions for the whole school', async () => {
    limitRoles();
    await give({ kind: 'institution' }, ['academics.view', 'members.view']);
    expect(JSON.stringify((await answerOf(await uses('class', 'c9', anis))).body)).toContain(
      'asg_limited_class',
    );
  });

  it.each([
    ['campus', 'campus-main', 'settings.view', []],
    ['academic_year', 'year-2026', 'academics.view', ['calendar_event']],
  ] as const)(
    'and for a %s every other kind also needs its own permission',
    async (resource, id, permission, hidden) => {
      await give({ kind: 'institution' }, [permission]);
      const kinds = async (caller: Caller) =>
        new Set(
          (await answerOf(await uses(resource, id, caller))).body.map(
            (item: { resource: string }) => item.resource,
          ),
        );
      const [seen, whole] = [await kinds(anis), await kinds(admin)];
      expect(whole.has(resource === 'campus' ? 'section' : 'calendar_event')).toBe(true);
      if (resource === 'campus') expect(seen).toEqual(new Set());
      for (const kind of hidden) expect(seen.has(kind)).toBe(false);
      if (resource === 'academic_year') expect(seen.has('section')).toBe(true);
    },
  );

  it('and a record is still protected by access the caller cannot see', async () => {
    limitRoles();
    changeDataset(testBrowser, 'rajarbag', (data) => {
      data.classes.push({ ...data.classes[0]!, id: 'c-empty', code: 'C-E', level: 13 });
      data.assignments.find((row) => row.id === 'asg_limited_class')!.scope = {
        kind: 'classes',
        classIds: ['c-empty'],
      };
    });
    await give({ kind: 'institution' }, ['academics.view', 'academics.manage']);
    expect((await read('/academics/classes/c-empty', anis)).dependents).toBe(0);
    const answer = await refused(() => remove('/academics/classes/c-empty', anis));
    expect(answer).toMatchObject({ status: 409, body: { code: 'in_use' } });
  });
});

describe('linking an account from another school', () => {
  const person = {
    name: name('Someone'),
    institutionalId: 'STF-9001',
    category: 'staff',
    title: name('Staff'),
    department: { en: '', bn: '' },
    start: 'active',
  };
  const link = (existingUserId: string) => send('/members', { ...person, existingUserId }, admin);
  /** Someone who exists only at Shapla, in whatever state the test needs. */
  const atShapla = (category: string, status: string) =>
    changeDataset(testBrowser, 'shapla', (data) => {
      data.people.usr_visitor = { id: 'usr_visitor', name: name('Visitor') };
      data.members.push({
        ...data.members[0]!,
        id: 'mbr_shapla_visitor',
        userId: 'usr_visitor',
        institutionalId: 'X-1',
        category: category as never,
        status: status as never,
      });
    });
  const listed = async () =>
    (await read('/members/linkable', admin)).map((item: { userId: string }) => item.userId);

  it.each([
    ['guardian', 'active'],
    ['student', 'active'],
    ['teacher', 'suspended'],
    ['staff', 'invited'],
  ])('refuses a %s who is %s, as the list does', async (category, status) => {
    atShapla(category, status);
    expect(await listed()).not.toContain('usr_visitor');
    const answer = await refused(() => link('usr_visitor'));
    expect(answer.status).toBe(404);
    // The same words as for an ID that does not exist, so nothing can be probed.
    expect(answer.body).toEqual((await refused(() => link('usr_nobody'))).body);
  });

  it('still accepts active staff, and everyone the list offers', async () => {
    atShapla('teacher', 'active');
    expect(await listed()).toContain('usr_visitor');
    expect((await link('usr_visitor')).status).toBe(201);
    expect(await listed()).not.toContain('usr_visitor');
    expect((await refused(() => link('usr_visitor'))).body.fields).toMatchObject({
      existingUserId: 'duplicate',
    });
  });

  it('refuses someone at a school the caller does not administer', async () => {
    atShapla('teacher', 'active');
    changeDataset(testBrowser, 'shapla', (data) => {
      data.members.find((row) => row.userId === 'usr_farhana')!.status = 'suspended';
    });
    expect((await refused(() => link('usr_visitor'))).status).toBe(404);
  });
});

describe('dates of years, sessions and terms stay consistent', () => {
  const year = '/academics/years/year-2026';
  const hsc = '/academics/sessions/session-hsc-2026';
  const change = async (path: string, fields: object) =>
    put(path, { ...(await read(path, admin)), ...fields }, admin);
  const addTerm = async (fields: object = {}) =>
    answerOf(
      await send(
        '/academics/terms',
        {
          yearId: 'year-2026',
          sessionId: 'session-hsc-2026',
          kind: 'term',
          name: name('Session term'),
          code: 'S1',
          startsOn: '2027-01-01',
          endsOn: '2027-05-31',
          ...fields,
        },
        admin,
      ),
    );

  it('a session cannot leave its terms outside, from either end', async () => {
    expect((await addTerm()).status).toBe(201);
    const late = await refused(() => change(hsc, { endsOn: '2027-03-31' }));
    expect(late).toMatchObject({ status: 422, body: { fields: { endsOn: 'cuts_records' } } });
    await addTerm({
      code: 'S0',
      name: name('Early'),
      startsOn: '2026-07-01',
      endsOn: '2026-08-31',
    });
    const early = await refused(() => change(hsc, { startsOn: '2026-08-01' }));
    expect(early.body.fields).toEqual({ endsOn: 'cuts_records' });
    expect((await change(hsc, { endsOn: '2027-05-31' })).status).toBe(200);
  });

  it('a new session is not confused by terms that belong to no session', async () => {
    const answer = await send(
      '/academics/sessions',
      {
        yearId: 'year-2026',
        name: name('Bridge session'),
        code: 'BRG-26',
        startsOn: '2026-03-01',
        endsOn: '2026-05-31',
        classIds: ['c6'],
      },
      admin,
    );
    expect(answer.status).toBe(201);
  });

  it('a session with terms cannot move to another year', async () => {
    await addTerm();
    const moved = await refused(() =>
      change(hsc, { yearId: 'year-2027', startsOn: '2027-01-01', endsOn: '2027-06-30' }),
    );
    expect(moved.body.fields).toMatchObject({ yearId: 'in_use' });
  });

  it('a year cannot leave its sessions, terms or events outside', async () => {
    changeDataset(testBrowser, 'rajarbag', (data) => {
      data.terms = [];
      data.events = [];
    });
    const answer = await refused(() => change(year, { startsOn: '2026-02-01' }));
    expect(answer.body.fields).toEqual({ endsOn: 'cuts_records' });
    // A session has to begin inside its year, but may end after it.
    expect((await refused(() => change(year, { endsOn: '2026-06-30' }))).status).toBe(422);
    expect((await change(year, { endsOn: '2026-11-30' })).status).toBe(200);
  });

  it('a term of a session that runs past the year does not block other changes to the year', async () => {
    expect((await addTerm()).status).toBe(201);
    expect((await change(year, { name: name('Renamed year') })).status).toBe(200);
  });

  it('a term cannot be placed outside its session, or in one that is archived', async () => {
    const before = saved();
    expect((await addTerm({ endsOn: '2027-07-31' })).body.fields).toEqual({ startsOn: 'outside' });
    expect(saved()).toBe(before);
    // Nobody may be enrolled in a session that is put away.
    const kept = await refused(() =>
      send(`${hsc}/status`, { status: 'archived', version: 1 }, admin),
    );
    expect(kept.body.code).toBe('in_use');
    changeDataset(testBrowser, 'rajarbag', (data) => {
      for (const row of data.enrollments) row.sessionId = null;
    });
    await send(`${hsc}/status`, { status: 'archived', version: 1 }, admin);
    expect((await addTerm()).body.fields).toEqual({ sessionId: 'unknown' });
  });

  it('an archived year cannot come back on top of another', async () => {
    const add = async (code: string) =>
      answerOf(
        await send(
          '/academics/years',
          { name: name(`Year ${code}`), code, startsOn: '2028-01-01', endsOn: '2028-12-31' },
          admin,
        ),
      );
    const first = (await add('2028')).body;
    const move = (status: string, version: number) =>
      send(`/academics/years/${first.id}/status`, { status, version }, admin);
    expect((await move('archived', 1)).status).toBe(200);
    expect((await add('2028-B')).status).toBe(201);
    expect((await refused(() => move('draft', 2))).body.fields).toEqual({ startsOn: 'overlap' });
  });
});

describe('dates must exist in the calendar', () => {
  const delegation = (endsOn: unknown) => ({
    memberId: 'mbr_rajarbag_anis',
    role: 'delegated_admin',
    scope: { kind: 'institution' },
    permissions: ['academics.view'],
    endsOn,
  });
  const grant = (endsOn: unknown) => send('/access/assignments', delegation(endsOn), admin);

  it('knows which days exist', () => {
    for (const day of ['2026-11-30', '2028-02-29', '2000-02-29', '2026-12-31']) {
      expect(isCalendarDay(day)).toBe(true);
    }
    for (const day of [
      ...['2026-11-31', '2026-02-29', '2100-02-29', '2026-13-01', '2026-00-10', '2026-12-00'],
      ...['2026-12-32', '2026-1-05', '2026-12-31T00:00:00Z', ' 2026-12-31', '', null, 20261231],
      undefined,
    ]) {
      expect(isCalendarDay(day)).toBe(false);
    }
  });

  it.each(['2026-11-31', '2027-02-29', '2026-13-01', '2026-12-00', 'tomorrow', '', null, 20261231])(
    'refuses a delegation that ends on %s',
    async (endsOn) => {
      const answer = await refused(() => grant(endsOn));
      expect(answer).toMatchObject({ status: 422, body: { fields: { request: 'end_date' } } });
      const preview = await answerOf(await send('/access/preview', delegation(endsOn), admin));
      expect(preview.body.refusals).toEqual([{ code: 'end_date' }]);
    },
  );

  it('keeps the first and last day a delegation may end on', async () => {
    expect((await refused(() => grant('2026-11-16'))).body.fields).toEqual({ request: 'end_date' });
    expect((await refused(() => grant('2027-11-18'))).body.fields).toEqual({ request: 'end_date' });
    expect((await grant('2027-11-17')).status).toBe(201);
    clock.now = '2027-11-17T10:00:00+06:00';
    expect((await call('/academics/years', { account: 'usr_anis' })).status).toBe(200);
    clock.now = '2027-11-18T10:00:00+06:00';
    expect((await call('/academics/years', { account: 'usr_anis' })).status).toBe(403);
  });

  it('accepts a delegation that ends today', async () => {
    expect((await grant('2026-11-17')).status).toBe(201);
  });

  it('holds for notices and policies as well', async () => {
    const notice = await refused(() =>
      send(
        '/notices',
        {
          title: 'Title',
          body: 'Body',
          audience: 'everyone',
          publishOn: '2026-11-31',
          important: false,
        },
        admin,
      ),
    );
    expect(notice.body.fields).toEqual({ publishOn: 'invalid' });
    const [{ revisions }] = await read('/policies', admin);
    const { attendance, revision } = revisions[0];
    const answer = await refused(() =>
      put(
        '/policies/attendance',
        { attendance, expectedRevision: revision, effectiveFrom: '2026-11-31', note: 'Test' },
        admin,
      ),
    );
    expect(answer.body.fields).toEqual({ effectiveFrom: 'required' });
  });
});
