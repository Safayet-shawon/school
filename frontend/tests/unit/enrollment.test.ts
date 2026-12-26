import { describe, expect, it } from 'vitest';
import { put, setUpMockApi } from './mock-api';
import {
  accepted,
  admin,
  answerOf,
  applied,
  change,
  data,
  delegate,
  enrolled,
  get,
  place,
  post,
  refused,
  reviewed,
  submission,
  text,
} from './phase-02';

setUpMockApi();

describe('enrolling an accepted applicant', () => {
  it('makes the account, the role, the record, the enrollment and the guardian request together', async () => {
    const before = data();
    const { id, reference, registration, studentId, input } = await enrolled();
    expect(registration).toMatchObject({
      institutionalId: 'STU-70001',
      applicationReference: reference,
      accountStatus: 'active',
      registration: 'complete',
      enrollment: { status: 'upcoming', roll: 1, source: 'admission' },
    });
    const now = data();
    const student = now.students.find((row) => row.id === studentId)!;
    const member = now.members.find((row) => row.id === student.memberId)!;
    expect(member).toMatchObject({ category: 'student', institutionalId: 'STU-70001' });
    expect(now.people[member.userId]!.name).toEqual(input.student.name);
    expect(now.assignments.filter((row) => row.memberId === member.id)).toMatchObject([
      { role: 'student' },
    ]);
    expect(now.enrollments.filter((row) => row.studentId === studentId)).toHaveLength(1);
    expect(now.guardianLinks.filter((row) => row.studentId === studentId)).toMatchObject([
      { status: 'pending', memberId: null, primary: true },
    ]);
    expect(now.documents.filter((row) => row.studentId === studentId)).toHaveLength(2);
    expect(now.applications.find((row) => row.id === id)).toMatchObject({
      status: 'enrolled',
      studentId,
    });
    // One identity, never a second copy of the same person.
    expect(now.members).toHaveLength(before.members.length + 1);
    expect(Object.keys(now.people)).toHaveLength(Object.keys(before.people).length + 1);
  });

  it('shows the student in the directory, in the accounts and in the history', async () => {
    const { studentId, input } = await enrolled();
    const found = (await get('/students?q=STU-70001')).body.items;
    expect(found).toMatchObject([
      { id: studentId, enrollment: { placement: { class: { id: 'c6' } } } },
    ]);
    const accounts = (await get('/members?q=STU-70001')).body.items;
    expect(accounts).toMatchObject([
      {
        name: input.student.name,
        category: 'student',
        roles: ['student'],
        title: { en: 'Class 6, Section A' },
      },
    ]);
    expect((await get(`/members/${accounts[0].id}`)).body.studentId).toBe(studentId);
    const kinds = (await get(`/students/${studentId}/history`)).body.items.map(
      (row: { resource: string; action: string }) => `${row.resource}:${row.action}`,
    );
    expect(kinds).toEqual(
      expect.arrayContaining([
        'application:submitted',
        'application:decided',
        'application:enrolled',
        'student:created',
        'enrollment:created',
        'guardian_link:created',
      ]),
    );
  });

  it('works only once', async () => {
    const { path, version } = await enrolled();
    const again = await refused(
      () =>
        post(`${path}/enrollment`, {
          version: version + 1,
          ...place({ roll: 2, institutionalId: 'STU-70002' }),
        }),
      409,
    );
    expect(again.body.fields).toEqual({ application: 'already_enrolled' });
  });

  it('is only for an accepted application', async () => {
    const { path, version } = await reviewed();
    const enroll = (at: number) => post(`${path}/enrollment`, { version: at, ...place() });
    await refused(() => enroll(version), 409);
    await post(`${path}/decision`, {
      version,
      decision: 'rejected',
      reason: 'No',
      exceptional: false,
    });
    await refused(() => enroll(version + 1), 409);
  });

  it('refuses a year, class, group, shift, section or session that does not fit', async () => {
    const { path, version } = await accepted();
    const wrong = async (more: object) =>
      (await refused(() => post(`${path}/enrollment`, { version, ...place(more) }))).body.fields;
    expect(await wrong({ sectionId: 'nowhere' })).toEqual({ sectionId: 'unknown' });
    // Another class, another shift, this year instead of next year, and a finished year.
    expect(await wrong({ sectionId: 'c7-a-2027' })).toEqual({ sectionId: 'mismatch' });
    expect(await wrong({ sectionId: 'c6-c-2027' })).toEqual({ sectionId: 'mismatch' });
    expect(await wrong({ sectionId: 'c6-a', sessionId: 'session-school-2026' })).toMatchObject({
      sectionId: 'mismatch',
    });
    expect(await wrong({ sectionId: 'c9-a-2025' })).toMatchObject({ sectionId: 'closed' });
    expect(await wrong({ sessionId: 'session-school-2026' })).toEqual({ sessionId: 'unknown' });
    expect(await wrong({ sessionId: null })).toEqual({ sessionId: 'required' });
    change((saved) => {
      saved.sections.find((row) => row.id === 'c6-a-2027')!.status = 'archived';
    });
    expect(await wrong({})).toMatchObject({ sectionId: 'inactive_record' });
  });

  it('refuses a full section, whatever was promised', async () => {
    const { path, version } = await accepted();
    change((saved) => {
      saved.sections.find((row) => row.id === 'c6-a-2027')!.capacity = 1;
      saved.enrollments[0]!.sectionId = 'c6-a-2027';
      saved.enrollments[0]!.closedAs = null;
    });
    const full = await refused(
      () => post(`${path}/enrollment`, { version, ...place({ roll: 5 }) }),
      422,
    );
    expect(full.body.fields).toEqual({ sectionId: 'section_full' });
  });

  it('refuses a student ID in use and a roll in use', async () => {
    await enrolled();
    const { path, version } = await accepted();
    const enroll = (more: object) => () => post(`${path}/enrollment`, { version, ...place(more) });
    const both = await refused(enroll({}));
    expect(both.body.fields).toEqual({ roll: 'roll_taken', institutionalId: 'duplicate' });
    // An ID belongs to one person of the school, whoever they are, in any case of letters.
    const staff = await refused(enroll({ roll: 2, institutionalId: 'adm-1001' }), 409);
    expect(staff.body.code).toBe('duplicate');
    await refused(enroll({ roll: 0, institutionalId: 'STU-70002' }), 422);
  });

  it('refuses a child who is a student here already', async () => {
    const known = data().students.find((row) => row.id === 'std_rajarbag_tahmid')!;
    const { path, version } = await accepted({
      student: {
        ...submission().student,
        name: text('Tahmid Rahman', 'তাহমিদ রহমান'),
        dateOfBirth: known.personal.dateOfBirth,
      },
    });
    const twice = await refused(() => post(`${path}/enrollment`, { version, ...place() }), 422);
    expect(twice.body.fields).toEqual({ application: 'known_student' });
  });

  it('needs the right to enroll, which deciding does not bring', async () => {
    const { path, version } = await accepted();
    await delegate('anis', { kind: 'institution' }, ['admissions.view', 'admissions.decide']);
    const other = { account: 'usr_anis' };
    await refused(() => post(`${path}/enrollment`, { version, ...place() }, other), 403);
  });
});

describe('the way rolls and IDs are given', () => {
  const rules = '/enrollment-rules';

  it('can be made stricter only while no two students would clash', async () => {
    const body = { version: 1, idPrefix: 'STU-', reason: 'One list for each class' };
    const answer = await refused(
      async () => put(rules, { ...body, rollScope: 'class' }, admin),
      422,
    );
    expect(answer.body.fields).toEqual({ rollScope: 'rolls_clash' });
    change((saved) => {
      saved.enrollments.forEach((row, index) => {
        row.roll = index + 1;
      });
    });
    const saved = await answerOf(await put(rules, { ...body, rollScope: 'class' }, admin));
    expect(saved.body).toMatchObject({ version: 2, rollScope: 'class' });
    // From now on a roll of another section of the class counts as well.
    await enrolled({ roll: 900 });
    const { path, version } = await accepted();
    const clash = await refused(() =>
      post(`${path}/enrollment`, {
        version,
        ...place({ sectionId: 'c6-b-2027', roll: 900, institutionalId: 'STU-70002' }),
      }),
    );
    expect(clash.body.fields).toEqual({ roll: 'roll_taken' });
  });

  it('suggest the next free ID and roll', async () => {
    const { path } = await accepted();
    const { body } = await get(`${path}/enrollment`);
    expect(body.suggestedId).toMatch(/^STU-\d+$/);
    expect(data().members.some((row) => row.institutionalId === body.suggestedId)).toBe(false);
    expect(body.sections.map((row: { section: { id: string } }) => row.section.id)).toEqual([
      'c6-a-2027',
      'c6-b-2027',
    ]);
  });
});

describe('records that enrollments depend on', () => {
  const section = async (id: string, more: object) => {
    const row = (await get(`/academics/sections/${id}`)).body;
    return put(`/academics/sections/${id}`, { ...row, ...more }, admin);
  };

  it('cannot change under the students in them', async () => {
    const wrong = async (more: object) => (await refused(() => section('c9-b', more))).body.fields;
    expect(await wrong({ classId: 'c10' })).toMatchObject({ classId: 'in_use' });
    expect(await wrong({ groupId: 'business' })).toMatchObject({ groupId: 'in_use' });
    expect(await wrong({ capacity: 5 })).toEqual({ capacity: 'below_enrolled' });
    await refused(
      () => post('/academics/sections/c9-b/status', { status: 'archived', version: 1 }),
      409,
    );
  });

  it('close an enrollment with its year, without a second change', async () => {
    const status = async () =>
      (await get('/students/std_rajarbag_tahmid')).body.enrollments.map(
        (row: { status: string }) => row.status,
      );
    expect(await status()).toEqual(['active', 'completed']);
    await post('/academics/years/year-2026/status', {
      status: 'completed',
      version: 1,
      reason: 'Early end',
    });
    expect(await status()).toEqual(['completed', 'completed']);
  });
});

describe('an application that fails half way', () => {
  it('leaves nothing behind', async () => {
    // Every check that can fail, one after another, compares all saved records before and after.
    const { path, version } = await accepted();
    for (const more of [
      { sectionId: '' },
      { roll: 1.5 },
      { institutionalId: '' },
      { start: 'admin' },
      { version: 1 },
    ]) {
      await refused(() => post(`${path}/enrollment`, { version, ...place(), ...more }));
    }
    expect((await get(path)).body).toMatchObject({ status: 'accepted', studentId: null });
    expect((await applied()).id).toBeTruthy();
  });
});
