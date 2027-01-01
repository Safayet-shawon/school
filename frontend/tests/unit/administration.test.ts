// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AccessRequest, Scope } from '@/api/types';
import { clock } from '@/mocks/clock';
import { answer } from '@/mocks/server';
import { coversScope, type SectionFacts } from '@/platform/access/scopes';
import { bandIssues } from '@/platform/policies/rules';
import { call, put, read, remove, send, setUpMockApi, testBrowser } from './mock-api';

setUpMockApi();

const admin = { account: 'usr_farhana' };
const deputy = { account: 'usr_lutfor' };
const json = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});
const post = async (path: string, body: unknown, caller = admin) =>
  json(await send(path, body, caller));
const member = (person: string) => `mbr_rajarbag_${person}`;
const whole: Scope = { kind: 'institution' };

const delegate = (change: Partial<AccessRequest> = {}): AccessRequest => ({
  memberId: member('anis'),
  role: 'delegated_admin',
  scope: whole,
  permissions: ['academics.view', 'academics.manage'],
  endsOn: '2026-12-31',
  ...change,
});

describe('scope containment', () => {
  const section = (id: string, shiftId: string, classId = 'c9'): SectionFacts => ({
    id,
    classId,
    shiftId,
    yearId: 'y',
    campusId: 'k',
  });
  const sections = [section('a', 'morning'), section('b', 'day'), section('c', 'day', 'c8')];
  const covers = (held: Scope[], wanted: Scope) => coversScope(held, wanted, sections);

  it('lets a wide scope include a narrow one, never the reverse', () => {
    const day: Scope = { kind: 'shift', shift: 'day' };
    expect(covers([whole], day)).toBe(true);
    expect(covers([day], whole)).toBe(false);
    expect(covers([day], { kind: 'sections', sectionIds: ['b', 'c'] })).toBe(true);
    expect(covers([day], { kind: 'sections', sectionIds: ['a', 'b'] })).toBe(false);
    expect(covers([day], { kind: 'shift', shift: 'morning' })).toBe(false);
    expect(covers([day], { kind: 'classes', classIds: ['c8'] })).toBe(false);
  });

  it('needs the same subject, and never accepts an empty or unknown list', () => {
    const maths: Scope = { kind: 'subject', subjectId: 'maths', sectionIds: ['a'] };
    expect(covers([maths], maths)).toBe(true);
    expect(covers([maths], { ...maths, subjectId: 'english' })).toBe(false);
    expect(covers([maths], { kind: 'sections', sectionIds: ['a'] })).toBe(false);
    expect(covers([{ kind: 'campus', campusId: 'k' }], { kind: 'sections', sectionIds: [] })).toBe(
      false,
    );
    expect(
      covers([{ kind: 'campus', campusId: 'k' }], { kind: 'sections', sectionIds: ['gone'] }),
    ).toBe(false);
  });

  it('adds up scopes of different kinds', () => {
    const held: Scope[] = [
      { kind: 'shift', shift: 'morning' },
      { kind: 'classes', classIds: ['c8'] },
    ];
    expect(covers(held, { kind: 'sections', sectionIds: ['a', 'c'] })).toBe(true);
    expect(covers(held, { kind: 'sections', sectionIds: ['a', 'b'] })).toBe(false);
  });
});

describe('giving access', () => {
  it('finds staff at once in a school with hundreds of students', async () => {
    const first = await read('/members?assignable=true&page=1&pageSize=6', admin);
    expect(first.items.map((item: { id: string }) => item.id)).toContain(member('anis'));

    const suspended = await post(`/members/${member('selina')}/status`, {
      status: 'suspended',
      reason: 'x',
      version: 1,
    });
    expect(suspended.status).toBe(200);
    const all = await read('/members?assignable=true&page=1&pageSize=100', admin);
    expect(all.pageInfo.total).toBe(all.items.length);
    for (const item of all.items) {
      expect(['student', 'guardian']).not.toContain(item.category);
      expect(item.status).not.toBe('suspended');
    }
    const everyone = await read('/members?page=1&pageSize=1', admin);
    expect(everyone.pageInfo.total).toBeGreaterThan(all.pageInfo.total + 300);
  });

  it('works from the next request on, and stops when it is taken back', async () => {
    const anis = { account: 'usr_anis' };
    expect((await call('/academics/years', anis)).status).toBe(403);
    const { status, body } = await post('/access/assignments', delegate());
    expect(status).toBe(201);
    expect((await call('/academics/years', anis)).status).toBe(200);
    const ended = await post(`/access/assignments/${body.id}/revoke`, { reason: 'Back at work' });
    expect(ended.body).toMatchObject({ status: 'revoked', revokeReason: 'Back at work' });
    expect((await call('/academics/years', anis)).status).toBe(403);
  });

  it('ends by itself after the last day', async () => {
    const { body } = await post('/access/assignments', delegate({ endsOn: '2026-11-20' }));
    clock.now = '2026-11-21T00:00:00+06:00';
    expect((await call('/academics/years', { account: 'usr_anis' })).status).toBe(403);
    const page = await read('/access/assignments?status=expired&pageSize=50', admin);
    expect(page.items.map((item: { id: string }) => item.id)).toContain(body.id);
  });

  it('is limited to one part of the school when it was given for that part', async () => {
    await post('/access/assignments', delegate({ scope: { kind: 'shift', shift: 'day' } }));
    const anis = { account: 'usr_anis' };
    const page = await read('/academics/sections?yearId=year-2026&pageSize=100', anis);
    expect(new Set(page.items.map((item: { shiftId: string }) => item.shiftId))).toEqual(
      new Set(['day']),
    );
    const change = async (id: string, extra = {}) => {
      const section = await read(`/academics/sections/${id}`, admin);
      return (await put(`/academics/sections/${id}`, { ...section, capacity: 90, ...extra }, anis))
        .status;
    };
    expect(await change('c9-c')).toBe(200);
    expect(await change('c9-a')).toBe(403);
    // Moving a section out of the shift would also move it out of reach.
    expect(await change('c9-d', { shiftId: 'morning' })).toBe(403);
    expect((await post('/academics/classes', {}, anis)).status).toBe(403);
  });

  it('refuses to give to oneself or to pass on the right to give', async () => {
    const own = await post('/access/assignments', delegate({ memberId: member('farhana') }));
    expect(own.status).toBe(403);
    expect(own.body).toMatchObject({ code: 'escalation', fields: { request: 'self' } });
    for (const permission of ['access.delegate', 'members.manage'] as const) {
      const { body } = await post('/access/assignments', delegate({ permissions: [permission] }));
      expect(body).toMatchObject({
        code: 'escalation',
        fields: { [permission]: 'never_delegated' },
      });
    }
  });

  it('refuses platform permissions and unknown roles', async () => {
    const platform = 'platform.institutions.view' as never;
    expect((await post('/access/assignments', delegate({ permissions: [platform] }))).status).toBe(
      403,
    );
    const role = 'platform_admin' as never;
    expect((await post('/access/assignments', delegate({ role }))).status).toBe(403);
    expect((await post('/access/assignments', delegate({ role: 'student' }))).status).toBe(403);
  });

  it('refuses a delegate who tries to delegate', async () => {
    await post('/access/assignments', delegate());
    const attempt = await post('/access/assignments', delegate({ memberId: member('selina') }), {
      account: 'usr_anis',
    });
    expect(attempt.status).toBe(403);
  });

  it('never gives a wider scope than the giver holds', async () => {
    // Lutfor holds these rights for the day shift only. The right to give comes from a changed role.
    const { refusalsFor } = await import('@/mocks/rules/access');
    const { createDataset } = await import('@/mocks/data/seed');
    const { sessionFor } = await import('@/mocks/data/sessions');
    const data = createDataset('rajarbag');
    data.roleOverrides.assistant_head = [
      'attendance.view',
      'academics.view',
      'access.delegate',
      'notices.view',
    ];
    const session = sessionFor(() => data, 'rajarbag', 'usr_lutfor', '2026-11-17')!;
    const codes = (scope: Scope, permissions: AccessRequest['permissions'] = ['attendance.view']) =>
      refusalsFor(data, session, delegate({ scope, permissions }), '2026-11-17').map(
        (item) => `${item.permission ?? ''}:${item.code}`,
      );
    expect(codes({ kind: 'shift', shift: 'morning' })).toContain('attendance.view:scope_too_wide');
    expect(codes(whole)).toContain('attendance.view:scope_too_wide');
    expect(codes({ kind: 'shift', shift: 'day' }, ['academics.manage'])).toContain(
      'academics.manage:not_held',
    );
    const inside = codes({ kind: 'shift', shift: 'day' });
    expect(inside.filter((code) => code.startsWith('attendance.view'))).toEqual([]);
  });

  it('stops counting when the giver is suspended or loses the right', async () => {
    const caller = { account: 'usr_kamrul' };
    expect((await call('/dashboard/summary', caller)).status).toBe(200);
    const principal = { account: 'usr_mahbub' };
    await post(
      `/members/${member('farhana')}/status`,
      { status: 'suspended', version: 1, reason: 'Long leave' },
      principal,
    );
    expect((await call('/dashboard/summary', caller)).status).toBe(403);
    const page = await read('/access/assignments?status=paused&kind=delegation', principal);
    // Everyone Farhana gave access to: the academic coordinator and the admission officer.
    expect(page.items.map((item: { person: { en: string } }) => item.person.en).sort()).toEqual([
      'Kamrul Hasan',
      'Rubina Haque',
    ]);
  });

  it('keeps school-wide rights school-wide', async () => {
    const { status, body } = await post(
      '/access/assignments',
      delegate({ scope: { kind: 'shift', shift: 'day' }, permissions: ['policies.manage'] }),
    );
    expect(status).toBe(422);
    expect(body.fields).toEqual({ 'policies.manage': 'whole_school_only' });
  });
});

describe('roles', () => {
  const change = async (role: string, permissions: string[], caller = admin) =>
    json(
      await put(
        `/access/roles/${role}`,
        { version: 1, permissions, reason: 'Agreed today' },
        caller,
      ),
    );

  it('change for everyone who holds them, at this school only', async () => {
    const finance = { account: 'usr_jahangir' };
    expect((await call('/audit', finance)).status).toBe(403);
    expect((await change('finance', ['notices.view', 'audit.view'])).status).toBe(200);
    expect((await call('/audit', finance)).status).toBe(200);
    const away = await read('/access/roles', { ...admin, tenant: 'shapla' });
    // Phase 08 gave this role its work. The other school keeps exactly that.
    expect(away.find((role: { id: string }) => role.id === 'finance').permissions).toEqual([
      'notices.view',
      'finance.view',
      'finance.configure',
      'finance.bill',
      'finance.collect',
      'finance.adjust',
      'finance.account',
      'finance.reconcile',
      'finance.export',
      // Phase 10: their own work, and paying out what somebody else approved.
      'staff.self',
      'payroll.disburse',
    ]);
  });

  it('cannot be used to widen one’s own access', async () => {
    expect((await change('hr', ['notices.view', 'audit.view'])).body.code).toBe('escalation');
    expect((await change('finance', ['notices.view', 'access.delegate'])).body.fields).toEqual({
      'access.delegate': 'never_delegated',
    });
    expect((await change('school_admin', ['notices.view'])).status).toBe(409);
    expect((await change('finance', ['notices.view'], deputy)).status).toBe(403);
  });
});

describe('accounts', () => {
  const person = {
    name: { en: 'Demo Person', bn: 'ডেমো ব্যক্তি' },
    institutionalId: 'tch-9001',
    category: 'teacher',
    title: { en: 'Teacher', bn: 'শিক্ষক' },
    department: { en: '', bn: '' },
    start: 'invited',
  };

  it('start with an invitation, then can sign in, and never show a password', async () => {
    const { status, body } = await post('/members', person);
    expect(status).toBe(201);
    expect(JSON.stringify(body)).not.toMatch(/password|demo-pass/i);
    const login = () =>
      send('/auth/login', { institutionalId: 'TCH-9001', password: 'demo-pass-2026' }, {});
    expect((await login()).status).toBe(403);
    await post(`/members/${body.id}/status`, { status: 'active', version: 1 });
    expect((await login()).status).toBe(200);
    expect((await post('/members', person)).body.fields).toEqual({ institutionalId: 'duplicate' });
  });

  it('close at once when suspended and open again when reactivated', async () => {
    const path = `/members/${member('selina')}/status`;
    const selina = { account: 'usr_selina' };
    expect((await call('/notices', selina)).status).toBe(200);
    expect((await post(path, { status: 'suspended', version: 1 })).status).toBe(422);
    await post(path, { status: 'suspended', version: 1, reason: 'Lost card' });
    expect((await call('/notices', selina)).status).toBe(403);
    await post(path, { status: 'active', version: 2 });
    expect((await call('/notices', selina)).status).toBe(200);
  });

  it('protect the last person who can manage access, and oneself', async () => {
    const suspend = (who: string, caller: typeof admin) =>
      post(
        `/members/${member(who)}/status`,
        { status: 'suspended', version: 1, reason: 'Test' },
        caller,
      );
    expect((await suspend('farhana', admin)).body.code).toBe('escalation');
    expect((await suspend('mahbub', admin)).status).toBe(200);
    const page = await read('/access/assignments?role=school_admin&status=active', admin);
    expect(page.items).toHaveLength(1);
  });

  it('are shared only between schools the same person administers', async () => {
    const people = await read('/members/linkable', admin);
    expect(people.length).toBeGreaterThan(0);
    const [first] = people;
    const { status } = await post('/members', { ...person, existingUserId: first.userId });
    expect(status).toBe(201);
    const stranger = await post('/members', { ...person, existingUserId: 'usr_nobody' });
    expect(stranger.status).toBe(404);
  });

  it('tell the browser when someone’s access has changed', async () => {
    const version = async () => {
      const cookie = `zs_demo_tenant=rajarbag; zs_demo_account=usr_anis; zs_demo_data=${testBrowser}`;
      const response = await answer(
        new Request('http://localhost/api/v1/notices', { headers: { cookie } }),
      );
      return response.headers.get('X-Access-Version');
    };
    const before = await version();
    expect(await version()).toBe(before);
    await post('/access/assignments', delegate());
    expect(await version()).not.toBe(before);
  });
});

describe('policies', () => {
  const band = (grade: string, from: number, to: number, point: number) => ({
    grade,
    from,
    to,
    point,
  });

  it('find gaps, overlaps and points out of order in grades', () => {
    const codes = (...bands: ReturnType<typeof band>[]) =>
      bandIssues(bands, 5).map(({ code, from, to }) => [code, from, to]);
    expect(codes(band('A', 50, 100, 5), band('F', 0, 49, 0))).toEqual([]);
    expect(codes(band('A', 55, 100, 5), band('F', 0, 49, 0))).toEqual([['gap', 50, 54]]);
    expect(codes(band('A', 45, 100, 5), band('F', 0, 49, 0))).toEqual([['overlap', 45, 49]]);
    expect(codes(band('A', 50, 90, 5), band('F', 5, 49, 0))).toEqual([
      ['start', 0, 4],
      ['end', 91, 100],
    ]);
    expect(codes(band('A', 50, 100, 1), band('F', 0, 49, 3))).toEqual([['points', 50, 100]]);
    expect(codes(band('A', 50, 100, 5), band('a', 0, 49, 0))[0]![0]).toBe('duplicate');
  });

  it('save a new revision, keep the old one and never reach back', async () => {
    const kinds = await read('/policies', admin);
    const current = kinds[0].revisions[0];
    expect(current.demonstration).toBe(true);
    const save = async (effectiveFrom: string, expectedRevision = 1) =>
      json(
        await put(
          '/policies/attendance',
          {
            expectedRevision,
            effectiveFrom,
            note: 'Board decision',
            attendance: { ...current.attendance, targetPercent: 95 },
          },
          admin,
        ),
      );
    expect((await save('2026-11-01')).body.fields).toEqual({ effectiveFrom: 'past' });
    const later = await save('2027-01-01');
    expect(later.body).toMatchObject({ currentRevision: 1 });
    expect(later.body.revisions).toHaveLength(2);
    expect((await read('/dashboard/attendance', admin)).target).toBe(0.92);
    clock.now = '2027-01-02T10:00:00+06:00';
    expect((await read('/dashboard/attendance', admin)).target).toBe(0.95);
    expect((await save('2027-02-01')).body.code).toBe('stale_record');
  });
});

describe('school settings', () => {
  it('refuse colours that are hard to read and change this school only', async () => {
    const { theme } = await read('/institution/settings', admin);
    const save = async (primary: string) =>
      json(await put('/institution/branding', { version: 1, theme: { ...theme, primary } }, admin));
    expect((await save('#FFD400')).body.fields).toEqual({ primary: 'contrast' });
    expect((await save('red')).body.fields).toEqual({ primary: 'colour' });
    expect((await save('#0B5D3B')).status).toBe(200);
    expect((await read('/institution')).theme.primary).toBe('#0B5D3B');
    expect((await read('/institution', { tenant: 'shapla' })).theme.primary).not.toBe('#0B5D3B');
  });

  it('close a workspace that is turned off, but never school administration', async () => {
    const settings = await read('/institution/settings', admin);
    const save = async (enabledWorkspaces: string[]) =>
      json(
        await put('/institution/modules', { version: settings.version, enabledWorkspaces }, admin),
      );
    expect((await save(['teacher'])).body.fields).toEqual({ enabledWorkspaces: 'required' });
    expect((await save(['admin', 'teacher'])).body.enabledWorkspaces).toEqual(['admin', 'teacher']);
  });
});

describe('imports', () => {
  const rows = [
    {
      line: 2,
      values: {
        code: 'LAB-9',
        name_en: 'Lab 9',
        name_bn: 'ল্যাব ৯',
        campus: 'MAIN',
        building: 'New',
        floor: '1',
        capacity: '40',
        category: 'science_lab',
      },
    },
    {
      line: 3,
      values: {
        code: 'LAB-9',
        name_en: 'Lab 9',
        name_bn: 'ল্যাব ৯',
        campus: 'MAIN',
        building: 'New',
        floor: '1',
        capacity: '40',
        category: 'science_lab',
      },
    },
    {
      line: 4,
      values: {
        code: 'LAB-10',
        name_en: 'Lab 10',
        name_bn: '',
        campus: 'MOON',
        building: 'New',
        floor: '1',
        capacity: 'many',
        category: 'spaceship',
      },
    },
  ];
  const request = { kind: 'rooms', fileName: 'rooms.csv', rows };

  it('check every row and save nothing before confirmation', async () => {
    const { body } = await post('/imports/preview', request);
    expect(body.counts).toEqual({ total: 3, valid: 1, duplicate: 1, invalid: 1 });
    expect(body.rows[2].problems).toEqual(
      expect.arrayContaining([
        { column: 'campus', code: 'unknown_code' },
        { column: 'category', code: 'unknown_value' },
        { column: 'capacity', code: 'number' },
        { column: 'name_en', code: 'required' },
      ]),
    );
    expect((await read('/academics/rooms?q=lab-9', admin)).items).toEqual([]);
  });

  it('add the good rows, keep a history and refuse a password column', async () => {
    const { status, body } = await post('/imports', request);
    expect(status).toBe(201);
    expect(body).toMatchObject({ added: 1 });
    expect((await read('/academics/rooms?q=lab-9', admin)).items).toHaveLength(1);
    expect((await read('/imports', admin)).items).toHaveLength(1);
    const secret = {
      kind: 'accounts',
      fileName: 'a.csv',
      rows: [{ line: 2, values: { password: 'x' } }],
    };
    const check = await post('/imports/preview', secret);
    expect(check.body.rows[0].problems).toContainEqual({
      column: 'password',
      code: 'unknown_column',
    });
  });
});

describe('history', () => {
  it('records who changed what, with the values before and after', async () => {
    const section = await read('/academics/sections/c9-b', admin);
    await put('/academics/sections/c9-b', { ...section, classTeacherId: 'usr_habibur' }, admin);
    const page = await read('/audit?resource=section', admin);
    expect(page.items[0]).toMatchObject({
      action: 'updated',
      actorId: 'usr_farhana',
      resourceName: { en: 'Class 9, Section B' },
    });
    expect(page.items[0].changes).toEqual([
      {
        field: 'classTeacherId',
        before: expect.objectContaining({ en: expect.stringContaining('Nasrin') }),
        after: expect.objectContaining({ en: expect.stringContaining('Habibur') }),
      },
    ]);
  });

  it('cannot be edited or removed, and stays with its own school', async () => {
    for (const method of ['PUT', 'DELETE', 'POST']) {
      const response = await answer(
        new Request('http://localhost/api/v1/audit/aud_1', {
          method,
          headers: { cookie: 'zs_demo_account=usr_farhana' },
        }),
      );
      expect(response.status).toBe(404);
    }
    await remove('/academics/groups/science', admin);
    const count = async (caller: object) => (await read('/audit', caller)).pageInfo.total;
    const before = await count({ ...admin, tenant: 'shapla' });
    await post('/academics/groups', { name: { en: 'New', bn: 'নতুন' }, code: 'NEW' });
    expect(await count(admin)).toBe(3);
    expect(await count({ ...admin, tenant: 'shapla' })).toBe(before);
  });
});
