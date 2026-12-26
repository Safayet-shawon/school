// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { call, put, read, remove, send, setUpMockApi } from './mock-api';

setUpMockApi();

const admin = { account: 'usr_farhana' };
const name = (value: string) => ({ en: value, bn: `${value} বাংলা` });
const json = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});
const post = async (path: string, body: unknown, caller = admin) =>
  json(await send(path, body, caller));

const newYear = {
  name: name('Year 2028'),
  code: '2028',
  startsOn: '2028-01-01',
  endsOn: '2028-12-31',
};
const newSection = {
  yearId: 'year-2026',
  classId: 'c9',
  groupId: 'science',
  shiftId: 'day',
  campusId: 'campus-main',
  name: name('E'),
  code: 'C9-E',
  capacity: 60,
  roomId: null,
  classTeacherId: null,
};

describe('academic years', () => {
  it('start as a draft and need terms before they can run', async () => {
    const { status, body } = await post('/academics/years', newYear);
    expect(status).toBe(201);
    expect(body).toMatchObject({ status: 'draft', version: 1, locked: false });
    await send(
      '/academics/years/year-2026/status',
      { status: 'completed', version: 1, reason: 'Finished early' },
      admin,
    );
    const start = () =>
      post(`/academics/years/${body.id}/status`, { status: 'active', version: 1 });
    expect((await start()).body.fields).toEqual({ status: 'no_terms' });
    await post('/academics/terms', {
      yearId: body.id,
      sessionId: null,
      kind: 'term',
      name: name('Only term'),
      code: 'T1',
      startsOn: '2028-01-01',
      endsOn: '2028-12-31',
    });
    expect((await start()).body).toMatchObject({ status: 'active' });
  });

  it('never run two at once', async () => {
    const { status, body } = await post('/academics/years/year-2027/status', {
      status: 'active',
      version: 1,
    });
    expect(status).toBe(409);
    expect(body.fields).toEqual({ status: 'other_active' });
  });

  it('refuse a repeated code, an overlap and dates the wrong way round', async () => {
    const fields = async (change: object) =>
      (await post('/academics/years', { ...newYear, ...change })).body.fields;
    expect(await fields({ code: '2026' })).toEqual({ code: 'duplicate' });
    expect(await fields({ startsOn: '2027-06-01' })).toMatchObject({ startsOn: 'overlap' });
    expect(await fields({ endsOn: '2027-12-01' })).toEqual({ endsOn: 'range' });
    expect(await fields({ startsOn: '2028-02-31' })).toEqual({ startsOn: 'required' });
  });

  it('keep a finished year readable but closed', async () => {
    const section = await read('/academics/sections/c9-a-2025', admin);
    expect(section.locked).toBe(true);
    const input = { ...section, id: undefined };
    const change = await json(await put('/academics/sections/c9-a-2025', input, admin));
    expect(change.body.code).toBe('record_locked');
    expect((await json(await remove('/academics/years/year-2025', admin))).body.code).toBe(
      'record_locked',
    );
  });

  it('ask why a year ends before its last day', async () => {
    const { status, body } = await post('/academics/years/year-2026/status', {
      status: 'completed',
      version: 1,
    });
    expect(status).toBe(422);
    expect(body.fields).toEqual({ reason: 'required' });
  });
});

describe('sections', () => {
  const fields = async (change: object) =>
    (await post('/academics/sections', { ...newSection, ...change })).body.fields;

  it('are checked against every record they point at', async () => {
    expect(await fields({ code: 'c9-a' })).toEqual({ code: 'duplicate' });
    expect(await fields({ name: name('C'), groupId: 'business' })).toEqual({ name: 'duplicate' });
    expect(await fields({ classId: 'c6' })).toEqual({ groupId: 'group_not_in_class' });
    expect(await fields({ classId: 'nowhere' })).toMatchObject({ classId: 'required' });
    expect(await fields({ yearId: 'year-2025' })).toEqual({ yearId: 'closed' });
    expect(await fields({ roomId: 'room-307' })).toEqual({ roomId: 'room_taken' });
    expect(await fields({ roomId: 'room-phy-lab' })).toEqual({ roomId: 'too_small' });
    expect(await fields({ classTeacherId: 'usr_nasrin' })).toEqual({
      classTeacherId: 'teacher_taken',
    });
    expect(await fields({ classTeacherId: 'usr_tahmid' })).toEqual({
      classTeacherId: 'not_teacher',
    });
  });

  it('refuse a change made from an old copy', async () => {
    const { body } = await post('/academics/sections', newSection);
    const save = (capacity: number) =>
      put(`/academics/sections/${body.id}`, { ...newSection, capacity, version: 1 }, admin);
    expect((await save(70)).status).toBe(200);
    expect((await json(await save(80))).body.code).toBe('stale_record');
    expect((await read(`/academics/sections/${body.id}`, admin)).capacity).toBe(70);
  });

  it('ignore anything that is not a field of the record', async () => {
    const { body } = await post('/academics/sections', {
      ...newSection,
      id: 'c9-a',
      status: 'archived',
      version: 40,
    });
    expect(body).toMatchObject({ status: 'active', version: 1 });
    expect(body.id).not.toBe('c9-a');
  });
});

describe('records in use', () => {
  it('cannot be removed or archived, and say what uses them', async () => {
    for (const path of [
      '/academics/classes/c9',
      '/academics/shifts/day',
      '/academics/rooms/room-307',
    ]) {
      const removed = await json(await remove(path, admin));
      expect(removed.status).toBe(409);
      expect(removed.body.code).toBe('in_use');
      const archived = await post(`${path}/status`, { status: 'archived', version: 1 });
      expect(archived.body.code).toBe('in_use');
    }
    const uses = await read('/dependencies?resource=class&id=c9', admin);
    expect(new Set(uses.map((item: { resource: string }) => item.resource))).toEqual(
      new Set(['section', 'subject_mapping', 'academic_session', 'admission_cycle', 'curriculum']),
    );
  });

  it('can go when nothing uses them, or be archived and restored', async () => {
    const { body } = await post('/academics/groups', { name: name('Vocational'), code: 'VOC' });
    const status = (value: string, version: number) =>
      post(`/academics/groups/${body.id}/status`, { status: value, version });
    expect((await status('archived', 1)).body.status).toBe('archived');
    expect((await status('active', 2)).body.status).toBe('active');
    expect((await remove(`/academics/groups/${body.id}`, admin)).status).toBe(204);
    expect((await call(`/academics/groups/${body.id}`, admin)).status).toBe(404);
  });
});

describe('subject plans', () => {
  const plan = {
    yearId: 'year-2026',
    subjectId: 'chemistry',
    classId: 'c9',
    requirement: 'compulsory',
    groupIds: ['science'],
    sectionIds: [],
    teachers: [{ sectionId: 'c9-a', teacherId: 'usr_golam' }],
  };

  it('connect a subject, a class, its groups and a teacher', async () => {
    const { status, body } = await post('/academics/subject-mappings', plan);
    expect(status).toBe(201);
    const member = await read('/members/mbr_rajarbag_golam', admin);
    expect(member.teaches).toContainEqual({ subjectId: 'chemistry', sectionId: 'c9-a' });
    expect((await post('/academics/subject-mappings', plan)).body.fields).toEqual({
      subjectId: 'duplicate',
    });
    expect(body.teachers).toEqual(plan.teachers);
  });

  it('refuse a teacher for a section outside the plan', async () => {
    const wrong = { ...plan, teachers: [{ sectionId: 'c9-c', teacherId: 'usr_golam' }] };
    expect((await post('/academics/subject-mappings', wrong)).body.fields).toEqual({
      teachers: 'unknown',
    });
  });
});

describe('shifts', () => {
  const evening = {
    name: name('Evening'),
    code: 'EVE',
    startsAt: '17:30',
    endsAt: '20:30',
    attendanceSessions: [{ name: name('Start'), opensAt: '17:30', closesAt: '17:45' }],
  };

  it('are not limited to two, and a new one appears in attendance', async () => {
    const { body } = await post('/academics/shifts', evening);
    const report = await read('/dashboard/attendance', admin);
    expect(report.shifts.map((item: { id: string }) => item.id)).toEqual([
      'morning',
      'day',
      body.id,
    ]);
    const own = await read(`/dashboard/attendance?shift=${body.id}`, admin);
    expect(own.days).toEqual([]);
  });

  it('keep their roll calls inside their own hours', async () => {
    const early = [{ name: name('Start'), opensAt: '16:00', closesAt: '17:45' }];
    const { body } = await post('/academics/shifts', { ...evening, attendanceSessions: early });
    expect(body.fields).toEqual({ attendanceSessions: 'outside_shift' });
  });
});

describe('calendar', () => {
  it('needs a reason to cancel and can bring the date back', async () => {
    const path = '/calendar/events/event-guardian-meeting/status';
    expect((await post(path, { status: 'cancelled', version: 1 })).status).toBe(422);
    const { body } = await post(path, { status: 'cancelled', version: 1, reason: 'Heavy rain' });
    expect(body).toMatchObject({ status: 'cancelled', cancelReason: 'Heavy rain' });
    expect((await post(path, { status: 'scheduled', version: 2 })).body).not.toHaveProperty(
      'cancelReason',
    );
  });

  it('filters by month and category', async () => {
    const page = await read(
      '/calendar/events?from=2026-12-01&to=2026-12-31&category=holiday',
      admin,
    );
    expect(page.items.map((item: { id: string }) => item.id)).toEqual(['event-victory-day']);
  });
});

describe('schools stay apart', () => {
  it('a change at one school does not reach another', async () => {
    const away = { ...admin, tenant: 'shapla' };
    await post('/academics/groups', { name: name('Vocational'), code: 'VOC' });
    const groups = await read('/academics/groups', away);
    expect(groups.items.map((item: { code: string }) => item.code)).not.toContain('VOC');
  });

  it('a record of another school does not exist here', async () => {
    const away = { ...admin, tenant: 'shapla' };
    for (const path of ['/academics/sections/c9-b', '/members/mbr_rajarbag_nasrin']) {
      expect((await call(path, admin)).status).toBe(200);
      expect((await call(path, away)).status).toBe(404);
    }
    // Nor for someone who is not a member of the other school at all.
    expect(
      (await call('/academics/years', { account: 'usr_kamrul', tenant: 'shapla' })).status,
    ).toBe(403);
  });

  it('a record cannot point at another school', async () => {
    const { body } = await post('/academics/sections', { ...newSection, classId: 'shapla_c9' });
    expect(body.fields).toMatchObject({ classId: 'required' });
  });
});
