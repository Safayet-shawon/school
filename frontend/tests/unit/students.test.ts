import { describe, expect, it } from 'vitest';
import type { GuardianLink } from '@/api/types';
import { put, setUpMockApi } from './mock-api';
import {
  admin,
  answerOf,
  change,
  data,
  delegate,
  enrolled,
  get,
  guardian,
  post,
  refused,
  reviewer,
  student,
  text,
} from './phase-02';

setUpMockApi();

const anis = { account: 'usr_anis' };
const tahmid = '/students/std_rajarbag_tahmid';
const profile = async (id = tahmid, caller = admin) => (await get(id, caller)).body;
/** A student in the morning shift, so out of reach for someone who sees the day shift only. */
const morningStudent = () => {
  const saved = data();
  const section = saved.sections.find((row) => row.id === 'c6-a')!;
  expect(section.shiftId).toBe('morning');
  const row = saved.enrollments.find((item) => item.sectionId === section.id && !item.closedAs)!;
  return saved.students.find((item) => item.id === row.studentId)!;
};

describe('the directory', () => {
  it('filters by every part of the placement, and pages without repeating anyone', async () => {
    const first = (await get('/students?classId=c9&shiftId=day&pageSize=5')).body;
    const second = (await get('/students?classId=c9&shiftId=day&pageSize=5&page=2')).body;
    const rows = [...first.items, ...second.items];
    expect(new Set(rows.map((row) => row.id)).size).toBe(10);
    for (const { enrollment } of rows) {
      expect(enrollment.placement).toMatchObject({ class: { id: 'c9' }, shift: { id: 'day' } });
    }
    const none = (await get('/students?classId=c9&groupId=business&sectionId=c9-b')).body;
    expect(none.pageInfo.total).toBe(0);
    const byYear = (await get('/students?yearId=year-2025')).body.items;
    expect(byYear.length).toBeGreaterThan(0);
    expect(byYear[0].enrollment.placement.year.id).toBe('year-2025');
  });

  it('is found by Bangla and English name and by ID in either digits', async () => {
    const { name, institutionalId } = await profile();
    const bangla = institutionalId.replace(/\d/g, (d: string) => '০১২৩৪৫৬৭৮৯'[Number(d)]!);
    for (const q of [name.en, name.bn, institutionalId, bangla, name.en.toUpperCase()]) {
      const { items } = (await get(`/students?q=${encodeURIComponent(q)}`)).body;
      expect(items.map((row: { id: string }) => row.id)).toContain('std_rajarbag_tahmid');
    }
  });

  it('gives a list row only what the list shows', async () => {
    const { items } = (await get('/students')).body;
    expect(Object.keys(items[0]).sort()).toEqual([
      'enrollment',
      'guardian',
      'id',
      'institutionalId',
      'name',
      'registration',
      'status',
    ]);
  });
});

describe('one part of the school', () => {
  it('limits the list, search, profile and every change to it', async () => {
    await delegate('anis', { kind: 'shift', shift: 'day' }, ['students.view', 'students.manage']);
    const outside = morningStudent();
    const list = (await get('/students?pageSize=100', anis)).body;
    expect(list.items.length).toBeGreaterThan(0);
    for (const row of list.items) expect(row.enrollment.placement.shift.id).toBe('day');
    const code = data().members.find((row) => row.id === outside.memberId)!.institutionalId;
    expect((await get(`/students?q=${code}`, anis)).body.pageInfo.total).toBe(0);
    const path = `/students/${outside.id}`;
    for (const end of ['', '/history', '/registration']) {
      await refused(async () => get(path + end, anis), 404);
    }
    const body = { version: 1, reason: 'x', status: 'inactive' };
    await refused(() => post(`${path}/status`, body, anis), 404);
    await refused(() => post(`${path}/achievements`, body, anis), 404);
    await refused(() => put(path, body, anis), 404);
  });

  it('shows guardians and documents only with permissions of their own, everywhere', async () => {
    await delegate('anis', { kind: 'institution' }, ['students.view']);
    const seen = await profile(tahmid, anis);
    expect(seen).toMatchObject({
      guardians: null,
      documents: null,
      guardian: null,
      memberId: null,
    });
    expect(seen.missingDocuments).toEqual([]);
    expect(seen.allowed).toEqual([]);
    expect(JSON.stringify(seen)).not.toMatch(/Shirin|01000/);
    const history = JSON.stringify((await get(`${tahmid}/history?pageSize=100`, anis)).body);
    expect(history).not.toMatch(/guardian_link|student_document|Shirin/);
    await refused(async () => get('/guardian-links', anis), 403);
    // Filtering by something hidden tells nothing either.
    expect((await get('/students?guardian=verified', anis)).body.pageInfo.total).toBe(0);
  });

  it('is not opened by another school or by a right to something else', async () => {
    const other = data('shapla').students[0]!;
    await refused(async () => get(`/students/${other.id}`), 404);
    await refused(async () => get(tahmid, reviewer), 403);
    await refused(async () => get('/students', { account: 'usr_nasrin' }), 403);
  });
});

describe('correcting a record', () => {
  const correct = async (more: object, caller = admin) => {
    const { version, name, personal, institutionalId } = await profile();
    const body = { version, name, personal, institutionalId, reason: 'Typing mistake', ...more };
    return answerOf(await put(tahmid, body, caller));
  };

  it('keeps the old and new value, who, when and why, in both histories', async () => {
    const before = await profile();
    const done = await correct({ name: text('Tahmid Rahman Khan', 'তাহমিদ রহমান খান') });
    expect(done.body).toMatchObject({ version: before.version + 1 });
    const { items } = (await get(`${tahmid}/history`)).body;
    expect(items[0]).toMatchObject({
      action: 'updated',
      resource: 'student',
      reason: 'Typing mistake',
      actor: { en: expect.stringContaining('Farhana') },
      changes: [{ field: 'name', before: before.name, after: { en: 'Tahmid Rahman Khan' } }],
    });
    const account = (await get(`/members/${before.memberId}`)).body;
    expect(account.name.en).toBe('Tahmid Rahman Khan');
    expect(data().audit.filter((row) => row.resourceId === before.memberId)).toHaveLength(1);
    // The account screen cannot change the name behind the back of the student record.
    const answer = await refused(async () =>
      put(`/members/${before.memberId}`, { ...account, name: text('Someone Else') }, admin),
    );
    expect(answer.body.fields).toEqual({ name: 'on_profile' });
  });

  it('needs a reason, a current version, a free ID and a real birthday', async () => {
    const wrong = async (more: object) => (await refused(() => correct(more))).body;
    const { personal, version } = await profile();
    expect(await wrong({ name: text('A'), reason: ' ' })).toMatchObject({
      fields: { reason: 'required' },
    });
    expect((await wrong({ version: version - 1 })).code).toBe('stale_record');
    expect((await wrong({ institutionalId: 'ADM-1001' })).code).toBe('duplicate');
    expect(
      (await wrong({ personal: { ...personal, dateOfBirth: '2012-02-30' } })).fields,
    ).toHaveProperty('dateOfBirth');
  });

  it('is never open to the student or a guardian', async () => {
    for (const caller of [student, guardian]) {
      await refused(async () => get(tahmid, caller), 403);
      await refused(() => correct({ name: text('Mine') }, caller), 403);
      await refused(async () => get('/students', caller), 403);
      await refused(() => post(`${tahmid}/achievements`, {}, caller), 403);
    }
  });

  it('moves an enrollment only inside its class and year, and never a finished one', async () => {
    const { enrollments } = await profile();
    const [now, before] = enrollments;
    const move = (row: { id: string; version: number }, more: object) => () =>
      put(
        `${tahmid}/enrollments/${row.id}`,
        { version: row.version, sectionId: 'c9-b', roll: 91, reason: 'Moved', ...more },
        admin,
      );
    const other = await refused(move(now, { sectionId: 'c10-a' }));
    expect(other.body.fields).toEqual({ sectionId: 'other_class' });
    const locked = await refused(move(before, { sectionId: 'c8-b-2025' }), 409);
    expect(locked.body.code).toBe('record_locked');
    const done = await answerOf(await move(now, { sectionId: 'c9-c', roll: 77 })());
    expect(done.body.enrollment).toMatchObject({
      roll: 77,
      placement: { section: { id: 'c9-c' } },
    });
    expect(done.body.enrollments).toHaveLength(2);
  });
});

describe('leaving and completing', () => {
  const status = async (value: string, id = tahmid, more: object = {}) => {
    const { version } = await profile(id);
    return post(`${id}/status`, { status: value, version, reason: 'Moved away', ...more });
  };

  it('ends the enrollment and the account role together, and can be undone', async () => {
    const left = await status('inactive');
    expect(left.body).toMatchObject({ status: 'inactive', enrollment: { status: 'ended' } });
    expect((await get('/me/student', student)).status).toBe(403);
    const back = await status('active');
    expect(back.body.status).toBe('active');
    expect((await get('/me/student', student)).status).toBe(200);
    // Coming back does not bring back the old seat: that is a new enrollment.
    const again = await post(`${tahmid}/enrollments`, {
      version: back.body.version,
      sectionId: 'c9-b',
      sessionId: 'session-school-2026',
      roll: 88,
      reason: 'Came back',
    });
    expect(again).toMatchObject({ status: 201, body: { enrollment: { roll: 88 } } });
    expect(again.body.enrollments).toHaveLength(3);
  });

  it('refuses steps that make no sense', async () => {
    expect((await refused(() => status('completed'), 422)).body.fields).toEqual({
      status: 'not_last_class',
    });
    await refused(() => status('alumni'), 409);
    await refused(() => status('inactive', tahmid, { reason: '' }), 422);
    await refused(() => status('inactive', tahmid, { version: 99 }), 409);
  });
});

describe('achievements and documents', () => {
  it('are added, and withdrawn with a reason instead of deleted', async () => {
    const { version } = await profile();
    const input = {
      version,
      title: text('Science fair, first', 'বিজ্ঞান মেলা, প্রথম'),
      kind: 'academic',
      awardedOn: '2026-10-01',
      note: '',
    };
    const made = await post(`${tahmid}/achievements`, input);
    expect(made.status).toBe(201);
    const [row] = made.body.achievements;
    await refused(() => post(`${tahmid}/achievements`, { ...input, version: version + 1 }), 409);
    await refused(
      () =>
        post(`${tahmid}/achievements`, { ...input, version: version + 1, awardedOn: '2027-01-01' }),
      422,
    );
    const gone = await post(`${tahmid}/achievements/${row.id}/withdraw`, {
      version: row.version,
      reason: 'Given to the wrong student',
    });
    expect(gone.body.achievements[0].withdrawnReason).toBe('Given to the wrong student');
    const own = (await get('/me/student', student)).body.achievements;
    expect(own.map((item: { id: string }) => item.id)).not.toContain(row.id);
  });

  it('record that a document was received and checked, never the file', async () => {
    const { version } = await profile();
    const file = { version, kind: 'previous_result', contentType: 'application/pdf', size: 9000 };
    const made = await post(`${tahmid}/documents`, { ...file, fileName: 'Real Name.pdf' });
    expect(made.status).toBe(201);
    expect(JSON.stringify(data().documents)).not.toContain('Real Name');
    const row = made.body.documents.find((item: { kind: string }) => item.kind === file.kind);
    await refused(
      () =>
        post(`${tahmid}/documents/${row.id}`, {
          version: version + 1,
          status: 'rejected',
          note: '',
        }),
      422,
    );
    await refused(
      () => post(`${tahmid}/documents`, { ...file, version: version + 1, size: 9e9 }),
      422,
    );
  });
});

describe('linking a guardian', () => {
  const link = async (id: string) =>
    ((await get('/guardian-links?pageSize=100')).body.items as GuardianLink[]).find(
      (row) => row.id === id,
    )!;
  const requested = async () => {
    const { studentId } = await enrolled();
    const row = data().guardianLinks.find((item) => item.studentId === studentId)!;
    return { studentId, id: row.id, version: row.version };
  };
  const verify = (id: string, more: object = {}, caller = admin) =>
    post(
      `/guardian-links/${id}/verification`,
      {
        version: 1,
        decision: 'verified',
        method: 'seen_in_person',
        existing: false,
        institutionalId: 'GRD-7001',
        start: 'active',
        note: '',
        ...more,
      },
      caller,
    );
  const revoke = (id: string, version: number) =>
    post(`/guardian-links/${id}/revocation`, {
      version,
      basis: 'court_order',
      reason: 'Order shown at the office',
    });

  it('gives no access before someone authorised verifies it', async () => {
    const { id, studentId } = await requested();
    expect(await link(id)).toMatchObject({ status: 'pending', institutionalId: null });
    const members = data().members.length;
    const done = await verify(id);
    expect(done.body).toMatchObject({
      status: 'verified',
      method: 'seen_in_person',
      simulated: true,
      institutionalId: 'GRD-7001',
    });
    expect(data().members).toHaveLength(members + 1);
    const person = data().members.find((row) => row.institutionalId === 'GRD-7001')!;
    expect(person.category).toBe('guardian');
    const child = data().students.find((row) => row.id === studentId)!;
    expect(person.userId).not.toBe(data().members.find((row) => row.id === child.memberId)!.userId);
    const caller = { account: person.userId };
    const children = (await get('/me/children', caller)).body;
    expect(children.map((row: { id: string }) => row.id)).toEqual([studentId]);
  });

  it('never accepts a matching name or phone number as proof', async () => {
    const { id } = await requested();
    change((saved) => {
      const row = saved.guardianLinks.find((item) => item.id === id)!;
      row.name = saved.people.usr_shirin!.name;
    });
    // Same name as an account that exists: it is still only used by its exact ID.
    const wrong = async (more: object) => (await refused(() => verify(id, more))).body.fields;
    expect(await wrong({ existing: true, institutionalId: 'GRD-9999' })).toEqual({
      institutionalId: 'unknown_code',
    });
    expect(await wrong({ existing: true, institutionalId: '01000-222333' })).toEqual({
      institutionalId: 'unknown_code',
    });
    expect(await wrong({ method: 'same_phone' })).toHaveProperty('method');
    const own = data().members.find((row) => row.userId === 'usr_farhana')!.institutionalId;
    expect(await wrong({ existing: true, institutionalId: own })).toEqual({
      institutionalId: 'self',
    });
    const shirin = data().members.find((row) => row.userId === 'usr_shirin')!.institutionalId;
    change((saved) => {
      saved.guardianLinks.find((item) => item.id === id)!.name = text('Another Person');
    });
    expect(await wrong({ existing: true, institutionalId: shirin })).toEqual({
      note: 'name_differs',
    });
  });

  it('lets one guardian have several children, and see exactly those', async () => {
    const own = async () =>
      (await get('/me/children', guardian)).body.map((row: { id: string }) => row.id).sort();
    const before = await own();
    expect(before).toContain('std_rajarbag_tahmid');
    const { id, studentId } = await requested();
    const path = `/me/children/${studentId}`;
    await refused(async () => get(path, guardian), 404);
    const shirin = data().members.find((row) => row.userId === 'usr_shirin')!.institutionalId;
    await verify(id, { existing: true, institutionalId: shirin, note: 'Aunt, seen with both' });
    expect(await own()).toEqual([...before, studentId].sort());
    expect((await get(path, guardian)).status).toBe(200);
  });

  it('refuses a child who is not linked, whatever ID is guessed', async () => {
    const mine = (await get('/me/children', guardian)).body.map((row: { id: string }) => row.id);
    const others = data().students.filter((row) => !mine.includes(row.id));
    for (const { id } of [...others.slice(0, 5), data('shapla').students[0]!, { id: 'none' }]) {
      await refused(async () => get(`/me/children/${id}`, guardian), 404);
    }
    // Being a guardian says nothing about the staff side, at this or another school.
    await refused(async () => get(tahmid, guardian), 403);
    await refused(async () => get('/me/children', { ...guardian, tenant: 'shapla' }), 403);
    await refused(async () => get('/me/student', guardian), 403);
    await refused(async () => get('/me/children', student), 403);
  });

  it('ends access with the very next request', async () => {
    const mine = data().guardianLinks.filter(
      (row) => row.memberId === 'mbr_rajarbag_shirin' && row.status === 'verified',
    );
    const [first, ...rest] = mine;
    const path = `/me/children/${first!.studentId}`;
    expect((await get(path, guardian)).status).toBe(200);
    await revoke(first!.id, first!.version);
    await refused(async () => get(path, guardian), 404);
    expect((await get('/me/children', guardian)).body).toHaveLength(rest.length);
    for (const row of rest) await revoke(row.id, row.version);
    // With no link left, the guardian role is gone as well.
    await refused(async () => get('/me/children', guardian), 403);
    expect(await link(first!.id)).toMatchObject({
      status: 'revoked',
      basis: 'court_order',
      endReason: 'Order shown at the office',
      endedBy: { en: expect.stringContaining('Farhana') },
    });
    await refused(() => revoke(first!.id, first!.version + 1), 409);
  });

  it('tells a guardian nothing about who else is linked', async () => {
    const { body } = await get('/me/children/std_rajarbag_tahmid', guardian);
    expect(body.guardians).toHaveLength(1);
    expect(JSON.stringify(body)).not.toMatch(/phone|address|01000|decidedBy|reason/);
  });

  it('keeps one first contact per student', async () => {
    const { studentId, id } = await requested();
    const second = await post(`/students/${studentId}/guardian-links`, {
      name: text('Second Guardian'),
      relationship: 'father',
      phone: '01000-444555',
      primary: false,
    });
    expect(second.status).toBe(201);
    await post(`/guardian-links/${second.body.id}/primary`, { version: 1 });
    const primary = data().guardianLinks.filter(
      (row) => row.studentId === studentId && row.primary,
    );
    expect(primary.map((row) => row.id)).toEqual([second.body.id]);
    expect((await link(id)).primary).toBe(false);
  });

  it('needs the right to manage guardians, inside the part of the school it is for', async () => {
    const { id } = await requested();
    await refused(() => verify(id, {}, reviewer), 403);
    await delegate('anis', { kind: 'shift', shift: 'day' }, ['guardians.view', 'guardians.manage']);
    await refused(() => verify(id, {}, anis), 404);
  });
});

describe('a student’s own record', () => {
  it('is theirs alone, and shows no staff notes', async () => {
    const { body } = await get('/me/student', student);
    expect(body).toMatchObject({ id: 'std_rajarbag_tahmid', enrollments: expect.any(Array) });
    expect(JSON.stringify(body)).not.toMatch(/phone|address|01000|reason/);
    for (const { id } of data().students.slice(0, 4)) {
      await refused(async () => get(`/me/children/${id}`, student), 403);
      await refused(async () => get(`/students/${id}`, student), 403);
    }
    await refused(async () => get('/me/student', admin), 403);
    await refused(async () => get('/me/student', {}), 401);
  });
});
