import { describe, expect, it } from 'vitest';
import type { AdmissionCycle } from '@/api/types';
import { applicationMoves } from '@/mocks/rules/admissions';
import { without } from '@/mocks/without';
import { put, setUpMockApi } from './mock-api';
import {
  accepted,
  admin,
  answerOf,
  applications,
  applied,
  change,
  data,
  delegate,
  get,
  post,
  principal,
  refused,
  reviewed,
  reviewer,
  submission,
  text,
} from './phase-02';

setUpMockApi();

const submit = (body: unknown, tenant = 'rajarbag') =>
  post('/public/admissions/applications', body, { tenant });

describe('the public form', () => {
  it('keeps all of 12 documents and refuses 13, dropping none', async () => {
    const photo = submission().documents[1]!;
    const files = (count: number) => [
      submission().documents[0]!,
      ...Array.from({ length: count - 1 }, (_, index) => ({ ...photo, size: 1000 + index })),
    ];
    const { body } = await refused(() => submit(submission({ documents: files(13) })), 422);
    expect(body.fields).toEqual({ documents: 'too_many_documents' });

    const { id } = await applied({ documents: files(12) });
    const kept = data().documents.filter((item) => item.applicationId === id);
    expect(kept.map(({ size }) => size)).toEqual(files(12).map(({ size }) => size));
  });

  it('takes a complete application and answers with a reference', async () => {
    const { status, body } = await submit(submission());
    expect(status).toBe(201);
    expect(body.reference).toMatch(/^APP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(Object.keys(body).sort()).toEqual(['class', 'reference', 'submittedAt', 'year']);
    const row = data().applications.find((item) => item.reference === body.reference)!;
    expect(row).toMatchObject({ status: 'submitted', classId: 'c6', studentId: null });
    expect(data().documents.filter((item) => item.applicationId === row.id)).toHaveLength(2);
    expect(data().audit[0]).toMatchObject({ action: 'submitted', resource: 'application' });
  });

  it.each([
    ['no name', { student: { ...submission().student, name: text('') } }, 'student.name'],
    [
      'no birthday',
      { student: { ...submission().student, dateOfBirth: '' } },
      'student.dateOfBirth',
    ],
    [
      'a day that does not exist',
      { student: { ...submission().student, dateOfBirth: '2015-02-30' } },
      'student.dateOfBirth',
    ],
    [
      'a required field missing',
      { student: { ...submission().student, address: '' } },
      'student.address',
    ],
    ['no guardian', { guardians: [] }, 'guardians'],
    [
      'a phone number that is not one',
      { guardians: [{ ...submission().guardians[0]!, phone: 'call me' }] },
      'guardians.0.phone',
    ],
    [
      'two first contacts',
      { guardians: [submission().guardians[0]!, submission().guardians[0]!] },
      'guardians',
    ],
    ['a required document missing', { documents: [] }, 'documents.birth_registration'],
    [
      'a file of a kind that is not taken',
      {
        documents: [
          { kind: 'birth_registration', contentType: 'text/html', size: 10 },
          submission().documents[1]!,
        ],
      },
      'documents.birth_registration',
    ],
    ['a class that is not offered', { classId: 'c8' }, 'classId'],
    ['a group the class does not have', { groupId: 'science' }, 'classId'],
    ['no declaration', { declaration: { accurate: true, privacy: false } }, 'declaration'],
  ])('refuses %s and saves nothing', async (_, more, field) => {
    const answer = await refused(() => submit({ ...submission(), ...more }), 422);
    expect(answer.body.fields).toHaveProperty([field]);
  });

  it('gives the same receipt when the same form arrives twice', async () => {
    const form = submission();
    const first = await submit(form);
    const count = data().applications.length;
    const again = await submit(form);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(data().applications).toHaveLength(count);
  });

  it('refuses a second application for the same child and class', async () => {
    const form = submission();
    await submit(form);
    const answer = await refused(
      () => submit({ ...form, submissionKey: 'another-submission-key' }),
      409,
    );
    expect(answer.body.code).toBe('duplicate');
  });

  it('takes nothing before, after or outside the published dates', async () => {
    const closed = async (edit: Parameters<typeof change>[0]) => {
      change(edit);
      const answer = await refused(() => submit(submission()), 409);
      expect(answer.body.fields).toEqual({ cycleId: 'admission_closed' });
    };
    const cycle = (set: object) =>
      closed((saved) => {
        Object.assign(saved.cycles[0]!, { status: 'published', ...set });
      });
    await cycle({ status: 'paused' });
    await cycle({ status: 'closed' });
    await cycle({ opensOn: '2026-11-18' });
    await cycle({ opensOn: '2026-11-01', closesOn: '2026-11-16' });
    // The third school's window ended a week ago in the starting records.
    const late = submission({
      cycleId: 'meghna_admission-2027',
      classId: 'meghna_c6',
      shiftId: 'meghna_morning',
      campusId: 'meghna_campus-main',
    });
    expect((await refused(() => submit(late, 'meghna'), 409)).body.code).toBe('conflict');
  });

  it('keeps an answer the school did not ask for out of the record', async () => {
    const { id } = await applied({
      student: { ...submission().student, religion: 'Not asked', name: text('Quiet Child') },
    });
    expect(data().applications.find((row) => row.id === id)!.student).not.toHaveProperty(
      'religion',
    );
  });

  it('shows families whether seats are left, never how many or whose', async () => {
    const { body } = await get('/public/admissions', {});
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ id: 'admission-2027', state: 'open' });
    expect(JSON.stringify(body)).not.toMatch(
      /capacity|enrolled|decisionRoles|draft|"applications"/,
    );
  });

  it('does not show a draft or answer for one', async () => {
    const form = submission({ cycleId: 'admission-2027-hsc', classId: 'c11', groupId: 'science' });
    await refused(() => submit(form), 404);
  });
});

describe('following an application without an account', () => {
  const progress = (body: object, tenant = 'rajarbag') =>
    post('/public/admissions/progress', body, { tenant });

  it('needs the reference and the birthday together, and says the same for either wrong', async () => {
    const { reference, input } = await applied();
    const { dateOfBirth } = input.student;
    const answer = await progress({ reference, dateOfBirth });
    expect(answer.body).toMatchObject({ reference, status: 'submitted' });
    expect(JSON.stringify(answer.body)).not.toMatch(/Test Child|Guardian|phone|address|apl_/);
    // Written by hand: small letters, spaces instead of dashes, Bangla digits.
    const loose = reference
      .toLowerCase()
      .replaceAll('-', ' ')
      .replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);
    expect((await progress({ reference: loose, dateOfBirth })).status).toBe(200);
    const wrong = [
      { reference, dateOfBirth: '2015-03-09' },
      { reference: 'APP-2222-2222', dateOfBirth },
      { reference: 'APP-2222-2222', dateOfBirth: '2015-03-09' },
      {},
    ];
    const answers = await Promise.all(wrong.map((body) => progress(body)));
    expect(new Set(answers.map((item) => JSON.stringify(item))).size).toBe(1);
    expect(answers[0]!.status).toBe(404);
    // Another school knows nothing about it.
    expect((await progress({ reference, dateOfBirth }, 'shapla')).status).toBe(404);
  });

  it('lets a family answer a request, once, with what was asked for', async () => {
    const { id, reference, input } = await applied();
    const who = { reference, dateOfBirth: input.student.dateOfBirth };
    const file = { kind: 'birth_registration', contentType: 'image/png', size: 5000 };
    const send = (body: object) => post('/public/admissions/answers', { ...who, ...body }, {});
    await refused(() => send({ note: 'Too early', documents: [file] }), 409);
    await post(`${applications}/${id}/review`, {
      version: 1,
      step: 'start',
      message: '',
      documents: [],
    });
    await post(`${applications}/${id}/review`, {
      version: 2,
      step: 'ask',
      message: 'Please send a clearer photo.',
      documents: ['birth_registration'],
    });
    const seen = await progress(who);
    expect(seen.body.request).toEqual({
      message: 'Please send a clearer photo.',
      documents: ['birth_registration'],
    });
    // The twelfth document is still read, the thirteenth refuses the answer. None is dropped.
    const many = await refused(() => send({ note: '', documents: Array(13).fill(file) }), 422);
    expect(many.body.fields).toEqual({ documents: 'too_many_documents' });
    const missing = await refused(() => send({ note: 'Here', documents: [] }), 422);
    expect(missing.body.fields).toEqual({ 'documents.birth_registration': 'document_missing' });
    expect((await send({ note: 'Here it is', documents: [file] })).body.status).toBe(
      'under_review',
    );
    await refused(() => send({ note: 'Again', documents: [file] }), 409);
    expect((await get(`${applications}/${id}`)).body).toMatchObject({
      status: 'under_review',
      answer: 'Here it is',
      request: null,
    });
  });
});

describe('reviewing', () => {
  it('goes step by step, with who, when and why kept for each', async () => {
    const { path } = await reviewed();
    const { body } = await get(path);
    expect(body.events.map((event: { to: string }) => event.to)).toEqual([
      'submitted',
      'under_review',
      'assessment_pending',
      'under_review',
    ]);
    expect(body.events[0].actor.en).toBe('Family, online');
    expect(body.events[1].actor.en).toContain('Farhana');
    expect(body.files.every((file: { status: string }) => file.status === 'verified')).toBe(true);
    expect(body.files[0].checkedBy.en).toContain('Farhana');
    expect(body.blocks).toEqual([]);
    expect(body.messages.every((item: { simulated: boolean }) => item.simulated)).toBe(true);
  });

  it('lets a reviewer review, but not decide or enroll', async () => {
    const { id } = await applied();
    const path = `${applications}/${id}`;
    const begun = await post(
      `${path}/review`,
      { version: 1, step: 'start', message: '', documents: [] },
      reviewer,
    );
    expect(begun.body.status).toBe('under_review');
    expect(begun.body.allowed).toEqual(
      expect.arrayContaining(['ask', 'schedule', 'correct', 'check_documents']),
    );
    expect(begun.body.allowed).not.toEqual(expect.arrayContaining(['accept']));
    for (const decision of ['accepted', 'rejected', 'waitlisted', 'reopened']) {
      const answer = await refused(
        () =>
          post(
            `${path}/decision`,
            { version: 2, decision, reason: 'x', exceptional: true },
            reviewer,
          ),
        403,
      );
      expect(answer.body.code).toBe('forbidden');
    }
    await refused(() => post(`${path}/enrollment`, {}, reviewer), 403);
    await refused(async () => get('/students', reviewer), 403);
  });

  it('needs a role the admission names, not only the permission', async () => {
    const { path, version } = await reviewed();
    change((saved) => {
      saved.cycles[0]!.decisionRoles = ['principal'];
    });
    const decide = { version, decision: 'accepted', reason: '', exceptional: false };
    await refused(() => post(`${path}/decision`, decide, admin), 403);
    expect((await get(path, admin)).body.allowed).not.toContain('accept');
    expect((await post(`${path}/decision`, decide, principal)).status).toBe(200);
  });

  it('refuses every step that is not the next one', async () => {
    const { id } = await applied();
    const path = `${applications}/${id}`;
    const decide = (decision: string, version = 1) =>
      post(`${path}/decision`, { version, decision, reason: 'Because', exceptional: true });
    // Straight from the inbox nothing can be decided, asked, assessed or enrolled.
    for (const decision of ['accepted', 'waitlisted', 'rejected', 'reopened']) {
      await refused(() => decide(decision), 409);
    }
    await refused(
      () => post(`${path}/review`, { version: 1, step: 'ask', message: 'x', documents: [] }),
      409,
    );
    await refused(
      () => post(`${path}/assessments`, { version: 1, heldOn: '2026-11-20', note: '' }),
      409,
    );
    await refused(() => post(`${path}/enrollment`, { version: 1 }), 409);
    await post(`${path}/review`, { version: 1, step: 'start', message: '', documents: [] });
    await refused(() => decide('reopened', 2), 409);
    await refused(() => decide('enrolled', 2), 409);
    expect(applicationMoves.enrolled).toEqual([]);
  });

  it('refuses to accept while something is unfinished, unless an exception is explained', async () => {
    const { id } = await applied();
    const path = `${applications}/${id}`;
    await post(`${path}/review`, { version: 1, step: 'start', message: '', documents: [] });
    const decide = (more: object) =>
      post(`${path}/decision`, {
        version: 2,
        decision: 'accepted',
        reason: '',
        exceptional: false,
        ...more,
      });
    const blocked = await refused(() => decide({ reason: 'Hurry' }), 409);
    expect(Object.keys(blocked.body.fields!)).toEqual([
      'documents_unverified',
      'assessment_unfinished',
    ]);
    expect((await refused(() => decide({ exceptional: true }), 422)).body.fields).toEqual({
      reason: 'required',
    });
    const done = await decide({ exceptional: true, reason: 'Moved here after a flood' });
    expect(done.body.events.at(-1)).toMatchObject({
      to: 'accepted',
      exceptional: true,
      reason: 'Moved here after a flood',
    });
    expect(data().audit[0]!.changes.map((item) => item.field)).toEqual(['status', 'exceptions']);
  });

  it('needs a reason to reject, and keeps the decision when it is reopened', async () => {
    const { path, version } = await reviewed();
    const reject = { version, decision: 'rejected', reason: ' ', exceptional: false };
    await refused(() => post(`${path}/decision`, reject), 422);
    const rejected = await post(`${path}/decision`, { ...reject, reason: 'Too young' });
    expect(rejected.body.status).toBe('rejected');
    const reopened = await post(`${path}/decision`, {
      version: version + 1,
      decision: 'reopened',
      reason: 'The birthday was read wrongly',
      exceptional: false,
    });
    expect(reopened.body.status).toBe('under_review');
    expect(reopened.body.events.slice(-2)).toMatchObject([
      { to: 'rejected', reason: 'Too young' },
      { to: 'under_review', exceptional: true },
    ]);
  });

  it('refuses a decision made on an old version, and the same decision twice', async () => {
    const { path, version } = await accepted();
    const again = { decision: 'accepted', reason: '', exceptional: false };
    const old = await refused(
      () => post(`${path}/decision`, { version: version - 1, ...again }),
      409,
    );
    expect(old.body.code).toBe('stale_record');
    const twice = await refused(() => post(`${path}/decision`, { version, ...again }), 409);
    expect(twice.body.code).toBe('conflict');
  });

  it('corrects what a family wrote only with a reason, and keeps the old value', async () => {
    const { path, version, input } = await reviewed();
    const next = { ...input.student, dateOfBirth: '2015-08-03' };
    const correct = async (body: object) =>
      answerOf(await put(path, { version, student: next, ...body }, admin));
    await refused(() => correct({ reason: '' }), 422);
    const done = await correct({ reason: 'Day and month were switched' });
    expect(done.body.student.dateOfBirth).toBe('2015-08-03');
    expect(data().audit[0]!.changes).toEqual([
      { field: 'dateOfBirth', before: text('2015-03-08'), after: text('2015-08-03') },
    ]);
  });
});

describe('admission settings', () => {
  const cycles = '/admissions/cycles';
  const input = async () => {
    const cycle = (await get(`${cycles}/admission-2027`)).body as AdmissionCycle;
    return without(cycle, 'id', 'version', 'status', 'state', 'applications', 'seats');
  };

  it('start as a draft, are published once they lead to a section, and close with a reason', async () => {
    change((saved) => {
      saved.cycles[0]!.status = 'closed';
    });
    const made = await post(cycles, { ...(await input()), name: text('Second round') });
    expect(made).toMatchObject({ status: 201, body: { status: 'draft', state: 'closed' } });
    const status = (value: string, version: number, reason?: string) =>
      post(`${cycles}/${made.body.id}/status`, { status: value, version, reason });
    await refused(() => status('paused', 1, 'x'), 409);
    expect((await status('published', 1)).body.state).toBe('open');
    await refused(() => status('paused', 2), 422);
    expect((await status('paused', 2, 'Form is being corrected')).body.state).toBe('paused');
    await refused(() => status('closed', 2, 'Old version'), 409);
    expect((await status('closed', 3, 'All seats taken')).body.state).toBe('closed');
  });

  it('refuse impossible settings', async () => {
    const base = await input();
    const wrong = async (more: object) =>
      (await refused(() => post(cycles, { ...base, ...more }), 422)).body.fields;
    expect(await wrong({ closesOn: '2026-10-01' })).toEqual({ closesOn: 'range' });
    expect(await wrong({ opensOn: '2026-02-30' })).toEqual({ opensOn: 'required' });
    expect(await wrong({ yearId: 'year-2025' })).toMatchObject({ yearId: 'closed' });
    expect(await wrong({ offers: [] })).toEqual({ offers: 'nothing_chosen' });
    const offer = { ...base.offers[0], groupIds: ['science'] };
    expect(await wrong({ offers: [offer] })).toEqual({ 'offers.0.groupIds': 'group_not_in_class' });
    expect(await wrong({ decisionRoles: ['class_teacher'] })).toEqual({
      decisionRoles: 'nothing_chosen',
    });
  });

  it('cannot offer one class in two open admissions of a year', async () => {
    const made = await post(cycles, { ...(await input()), name: text('Twin') });
    const answer = await refused(
      () => post(`${cycles}/${made.body.id}/status`, { status: 'published', version: 1 }),
      422,
    );
    expect(answer.body.fields).toEqual({ offers: 'offered_elsewhere' });
  });

  it('count seats from the sections, the students in them and the accepted', async () => {
    const seat = async () =>
      (await get(`${cycles}/admission-2027`)).body.seats.find(
        (row: { classId: string; shiftId: string }) =>
          row.classId === 'c6' && row.shiftId === 'morning',
      );
    const before = await seat();
    expect(before.available).toBe(before.capacity - before.enrolled - before.accepted);
    await accepted();
    expect((await seat()).available).toBe(before.available - 1);
  });

  it('are not for a reviewer to change', async () => {
    expect((await get(cycles, reviewer)).status).toBe(200);
    await refused(async () => post(cycles, await input(), reviewer), 403);
    await refused(
      () => post(`${cycles}/admission-2027/status`, { status: 'closed', version: 1 }, reviewer),
      403,
    );
  });
});

describe('one part of the school', () => {
  const day = { account: 'usr_anis' };
  const view = ['admissions.view', 'admissions.review'];

  it('limits lists, counts, single records and actions alike', async () => {
    await delegate('anis', { kind: 'shift', shift: 'day' }, view);
    const mine = (await get(`${applications}?pageSize=100`, day)).body;
    const all = (await get(`${applications}?pageSize=100`)).body;
    const inside = all.items.filter((row: { shift: { id: string } }) => row.shift.id === 'day');
    expect(mine.items.map((row: { id: string }) => row.id)).toEqual(
      inside.map((row: { id: string }) => row.id),
    );
    expect(mine.pageInfo.total).toBeLessThan(all.pageInfo.total);
    const overview = (await get('/admissions/overview', day)).body;
    expect(overview.total).toBe(mine.pageInfo.total);
    expect((await get('/admissions/overview')).body.availableSeats).toBeGreaterThan(
      overview.availableSeats,
    );
    const outside = all.items.find(
      (row: { shift: { id: string }; status: string }) =>
        row.shift.id === 'morning' && row.status === 'submitted',
    );
    const path = `${applications}/${outside.id}`;
    await refused(async () => get(path, day), 404);
    await refused(
      () => post(`${path}/review`, { version: 1, step: 'start', message: '', documents: [] }, day),
      404,
    );
    // Searching for the child by name or reference finds nothing either.
    for (const q of [outside.reference, outside.name.en]) {
      const found = (await get(`${applications}?q=${encodeURIComponent(q)}`, day)).body;
      expect(found.items.map((row: { id: string }) => row.id)).not.toContain(outside.id);
    }
  });

  it('shows guardians and documents only with rights of their own', async () => {
    await delegate('anis', { kind: 'institution' }, view);
    const { id } = await applied();
    const seen = (await get(`${applications}/${id}`, day)).body;
    expect(seen).toMatchObject({ guardians: null, files: null, documents: null });
    expect(seen.missingDocuments).toEqual([]);
    expect(JSON.stringify(seen)).not.toMatch(/Test Guardian|01000-222333/);
    const full = (await get(`${applications}/${id}`, reviewer)).body;
    expect(full.guardians).toHaveLength(1);
    expect(full.files).toHaveLength(2);
  });

  it('never reaches another school', async () => {
    const other = data('shapla').applications[0]!;
    const path = `${applications}/${other.id}`;
    await refused(async () => get(path), 404);
    await refused(
      () => post(`${path}/review`, { version: 1, step: 'start', message: '', documents: [] }),
      404,
    );
    // Rubina works at one school only. At another, being signed in opens nothing.
    await refused(async () => get(applications, { ...reviewer, tenant: 'shapla' }), 403);
  });
});
