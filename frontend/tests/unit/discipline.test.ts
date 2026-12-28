// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ChildDiscipline, ClearanceReview, WarningPolicy } from '@/api/types';
import { clock } from '@/mocks/clock';
import { studentName } from '@/mocks/data/students';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import {
  admin,
  assistant,
  change,
  data,
  delegate,
  delwar,
  get,
  golam,
  guardian,
  nasrin,
  post,
  principal,
  refused,
  student,
} from './phase-03';
import { kaniz, sadia, today } from './phase-04';
import {
  atAssistantHead,
  atClassTeacher,
  atPrincipal,
  caseOf,
  done,
  incident,
  newKey,
  nurjahan,
  reported,
  step,
  tahmidId,
  verify,
} from './phase-05';

setUpMockApi();

const rules = (edit: (warnings: WarningPolicy) => void, sample = false) =>
  change((all) => {
    for (const revision of all.policies.discipline) {
      if (revision.discipline?.warnings) edit(revision.discipline.warnings);
      revision.demonstration = sample;
    }
  });
const messages = async (): Promise<ChildDiscipline[]> =>
  (await get('/me/discipline', guardian)).body;
const about = async (studentId: string) =>
  (await messages()).find(({ child }) => child.id === studentId)!;
const clearanceOf = async (studentId: string, caller = principal): Promise<ClearanceReview> =>
  (await get('/discipline/clearance?page=1&pageSize=50', caller)).body.items.find(
    (item: ClearanceReview) => item.student.id === studentId,
  );
const report = async (query: string, caller = admin) =>
  (await get(`/discipline/reports?${query}`, caller)).body;
const month = 'from=2026-11-01&to=2026-11-30';

describe('reporting an incident', () => {
  it('opens one case at the first level for a student of the class', async () => {
    const kase = await reported();
    expect(kase.summary).toMatchObject({
      level: 1,
      state: 'open',
      status: 'review_due',
      student: { id: tahmidId },
      reportedBy: { id: 'usr_sadia' },
    });
    expect(kase.tasks).toHaveLength(1);
    expect(kase.timeline.map(({ kind }) => kind)).toEqual(['incident_reported', 'task_assigned']);
    expect(data().audit.some((row) => row.resourceId === kase.summary.id)).toBe(true);
  });

  it('refuses a student of another section, and a section the teacher does not teach', async () => {
    const other = () =>
      post('/discipline/incidents', incident({ studentId: 'std_rajarbag_s121' }), sadia);
    expect((await refused(other, 422)).body.fields).toEqual({ studentId: 'not_in_section' });
    await refused(() => post('/discipline/incidents', incident(), delwar), 404);
    await refused(() => get('/discipline/courses/c9-b?date=2026-11-17', delwar), 404);
  });

  it('does nothing for a student, a guardian or the office without a class', async () => {
    await refused(() => post('/discipline/incidents', incident(), student), 403);
    await refused(() => post('/discipline/incidents', incident(), guardian), 403);
    await refused(() => post('/discipline/incidents', incident(), nurjahan), 403);
  });

  it('keeps one record when the same report is sent twice', async () => {
    const body = incident();
    const first = await post('/discipline/incidents', body, sadia);
    const again = await post('/discipline/incidents', body, sadia);
    expect(again.status).toBe(201);
    expect(again.body.summary.id).toBe(first.body.summary.id);
    const { body: other } = await refused(
      () => post('/discipline/incidents', { ...body, category: 'property' }, sadia),
      409,
    );
    expect(other.fields).toEqual({ submissionKey: 'used_for_other_content' });
    const { body: twice } = await refused(
      () => post('/discipline/incidents', { ...body, submissionKey: newKey() }, sadia),
      409,
    );
    expect(twice.fields).toEqual({ description: 'already_reported' });
  });

  it('refuses a day ahead, a day outside the year and a lesson that did not take place', async () => {
    const answer = async (more: object) =>
      (await refused(() => post('/discipline/incidents', incident(more), sadia))).body.fields;
    expect(await answer({ occurredOn: '2026-11-18' })).toMatchObject({ occurredOn: 'future' });
    expect(await answer({ occurredOn: '2025-11-18' })).toMatchObject({
      occurredOn: 'outside_year',
    });
    expect(await answer({ reviewBy: '2026-12-10' })).toMatchObject({ reviewBy: 'too_far' });
    expect(await answer({ lessonId: 'lesson-of-nobody' })).toMatchObject({
      lessonId: 'not_offered',
    });
  });

  it('refuses everything in a year that is finished', async () => {
    const kase = await reported();
    change((all) => {
      const { yearId } = all.sections.find((row) => row.id === 'c9-b')!;
      all.years.find((row) => row.id === yearId)!.status = 'completed';
    });
    await refused(() => post('/discipline/incidents', incident(), sadia), 409);
    await refused(() => verify(kase, 'completed'), 409);
    expect((await caseOf(kase.summary.id, nasrin)).may.escalateTo).toEqual([]);
  });

  it('waits for rules of the school, and keeps the older count as it was', async () => {
    change((all) => {
      for (const revision of all.policies.discipline) delete revision.discipline?.warnings;
    });
    const { body } = await refused(() => post('/discipline/incidents', incident(), sadia), 409);
    expect(body.fields).toEqual({ case: 'no_rules' });
    const policies = (await get('/policies', admin)).body;
    expect(JSON.stringify(policies)).toContain('countWithinDays');
  });
});

describe('corrective work', () => {
  const planned = async (from = nasrin) => {
    const { body } = await get('/discipline/courses/c9-b?date=2026-11-17&subjectId=english', from);
    return body.reviewers.find(
      (item: { person: { id: string } }) => item.person.id === 'usr_nasrin',
    ).lessons;
  };

  it('stands in the lesson it was planned for', async () => {
    const [lesson] = await planned(sadia);
    expect(lesson).toMatchObject({ date: today, startsAt: '11:25' });
    const kase = await reported({ task: { ...incident().task!, reviewLessonId: lesson.id } });
    const { body } = await get(
      `/discipline/tasks?lessonId=${lesson.id}&page=1&pageSize=20`,
      nasrin,
    );
    expect(body.items.map((item: { caseId: string }) => item.caseId)).toContain(kase.summary.id);
    // Another teacher's list does not have it.
    const golams = await get(`/discipline/tasks?lessonId=${lesson.id}&page=1&pageSize=20`, golam);
    expect(JSON.stringify(golams.body)).not.toContain(kase.tasks[0]!.id);
  });

  it('is verified by the reviewer, in words that nobody can change afterwards', async () => {
    const kase = await reported();
    await refused(() => verify(kase, 'completed', sadia), 403);
    expect((await verify(kase, 'completed')).status).toBe(200);
    const after = await caseOf(kase.summary.id, sadia);
    expect(after.tasks[0]).toMatchObject({
      state: 'verified_completed',
      verifications: [{ result: 'completed' }],
    });
    // Completed work gives no reason to move the case up.
    expect(after.summary.mayMoveUp).toBeNull();
    await refused(() => verify(kase, 'incomplete'), 409);
  });

  it('that nobody looked at is not work that failed', async () => {
    const kase = await reported({ reviewBy: '2026-11-19' });
    clock.now = clock.now.replace(today, '2026-11-18');
    const waiting = await caseOf(kase.summary.id, nasrin);
    expect(waiting.tasks[0]!.state).toBe('awaiting_review');
    expect(waiting.summary.mayMoveUp).toBeNull();
    const { tasks } = await report(month);
    expect((await verify(kase, 'incomplete')).status).toBe(200);
    expect((await caseOf(kase.summary.id, nasrin)).summary.mayMoveUp).toBe('work_incomplete');
    expect((await report(month)).tasks.incomplete).toBe(tasks.incomplete + 1);
  });

  it('moves to the next class when its own is on a day off', async () => {
    const lessons = await planned(sadia);
    const wednesday = lessons.find((item: { date: string }) => item.date === '2026-11-18');
    const kase = await reported({
      task: { ...incident().task!, dueOn: '2026-11-18', reviewLessonId: wednesday.id },
    });
    expect(kase.tasks[0]).toMatchObject({ reviewOn: '2026-11-18', lessonMoved: false });
    change((all) => {
      all.events.push({
        ...all.events[0]!,
        id: 'sudden-holiday',
        category: 'holiday',
        startsOn: '2026-11-18',
        endsOn: '2026-11-18',
        status: 'scheduled',
      } as (typeof all.events)[number]);
    });
    const moved = (await caseOf(kase.summary.id, nasrin)).tasks[0]!;
    expect(moved).toMatchObject({ reviewOn: '2026-11-19', lessonMoved: true });
    clock.now = clock.now.replace(today, '2026-11-18');
    await refused(() => verify(kase, 'completed'), 409);
  });

  it('can wait for a later class only as often as the policy says', async () => {
    const [lesson] = await planned(sadia);
    const kase = await reported({ task: { ...incident().task!, reviewLessonId: lesson.id } });
    await refused(() => verify(kase, 'deferred', nasrin, ''), 422);
    rules((warnings) => (warnings.mostDeferrals = 1));
    expect((await verify(kase, 'deferred')).status).toBe(200);
    const later = (await caseOf(kase.summary.id, nasrin)).tasks[0]!;
    expect(later).toMatchObject({ state: 'rescheduled', deferralsLeft: 0 });
    expect(later.reviewOn > today).toBe(true);
    clock.now = clock.now.replace(today, later.reviewOn);
    await refused(() => verify(kase, 'deferred'), 409);
  });
});

describe('the four levels', () => {
  it('open the next review only when a rule gives a reason', async () => {
    const kase = await reported();
    const up =
      (toLevel: number, caller = nasrin) =>
      () =>
        step(kase.summary.id, 'escalations', { toLevel, reason: 'Please look at it.' }, caller);
    expect((await refused(up(2), 409)).body.fields).toEqual({ toLevel: 'not_eligible' });
    await verify(kase, 'incomplete');
    expect((await caseOf(kase.summary.id, nasrin)).summary).toMatchObject({
      level: 1,
      mayMoveUp: 'work_incomplete',
    });
    // A class teacher has no right to leave a level out, whatever the policy says.
    await refused(up(3), 403);
    const before = await caseOf(kase.summary.id, nasrin);
    const body = {
      version: before.summary.version,
      submissionKey: newKey(),
      toLevel: 2,
      reason: 'The work was not done.',
    };
    const path = `/discipline/cases/${kase.summary.id}/escalations`;
    expect((await post(path, body, nasrin)).body.summary.level).toBe(2);
    // Sent again after a lost answer: still one step.
    expect((await post(path, body, nasrin)).body.summary.level).toBe(2);
    await refused(() => post(path, { ...body, submissionKey: newKey() }, nasrin), 409);
    const steps = (await caseOf(kase.summary.id, nasrin)).timeline.filter(
      ({ kind }) => kind === 'escalated',
    );
    expect(steps).toHaveLength(1);
  });

  it('leave a level out only by an override the policy allows', async () => {
    const kase = await reported();
    const skip = (caller = principal) =>
      step(kase.summary.id, 'escalations', { toLevel: 4, reason: 'Safety of others.' }, caller);
    await refused(skip);
    rules((warnings) => (warnings.allowSkipping = true));
    await refused(() => skip(nasrin));
    const answer = await skip();
    expect(answer.status).toBe(200);
    expect(answer.body.summary.level).toBe(4);
    expect(answer.body.timeline.at(-1)).toMatchObject({ kind: 'escalated', override: true });
  });

  it('give the assistant head the own shift and nothing else', async () => {
    const { summary } = await atAssistantHead();
    expect(summary.level).toBe(3);
    expect((await caseOf(summary.id, nurjahan)).may.resolve).toBe(true);
    await refused(() => get(`/discipline/cases/${summary.id}`, assistant), 404);
    const day = data().disciplineCases.find((row) => row.sectionId === 'c8-c')!;
    await refused(() => get(`/discipline/cases/${day.id}`, nurjahan), 404);
    expect((await get(`/discipline/cases/${day.id}`, assistant)).status).toBe(200);
  });

  it('end with the decision of the principal, and keep all of the history', async () => {
    const { summary } = await atPrincipal();
    const before = await caseOf(summary.id, principal);
    expect(before.warning).toMatchObject({ level: 4, activeCases: 1 });
    await refused(() =>
      step(summary.id, 'resolution', { outcome: 'improved', reason: 'Done.' }, nasrin),
    );
    const after = await done(
      summary.id,
      'resolution',
      { outcome: 'recorded_in_error', reason: 'The essay was found in the office.' },
      principal,
    );
    expect(after.summary).toMatchObject({ state: 'resolved', status: 'resolved' });
    expect(after.warning.level).toBe(0);
    expect(after.warning.incidents).toBe(before.warning.incidents);
    expect(after.timeline.slice(0, before.timeline.length)).toEqual(before.timeline);
    expect(after.incident).toEqual(before.incident);
    expect(after.resolutions).toHaveLength(1);
    await refused(
      () => step(summary.id, 'resolution', { outcome: 'improved', reason: 'Again.' }, principal),
      409,
    );
    const again = await done(summary.id, 'reopening', { reason: 'New facts.' }, principal);
    expect(again.summary.state).toBe('open');
    expect(again.resolutions[0]!.reopened).not.toBeNull();
  });

  it('let a warning end some time after the case was resolved', async () => {
    const kase = await reported();
    await verify(kase, 'completed');
    const after = await done(
      kase.summary.id,
      'resolution',
      { outcome: 'improved', reason: 'The essay is here.' },
      nasrin,
    );
    expect(after.warning).toMatchObject({ level: 1, activeCases: 1, endsOn: '2026-12-17' });
    clock.now = clock.now.replace(today, '2026-12-18');
    expect((await caseOf(kase.summary.id, nasrin)).warning.level).toBe(0);
  });

  it('refuse a decision made on an older version', async () => {
    const kase = await reported();
    await verify(kase, 'incomplete');
    const { body } = await refused(
      () =>
        post(
          `/discipline/cases/${kase.summary.id}/escalations`,
          { version: kase.summary.version, submissionKey: newKey(), toLevel: 2, reason: 'Old.' },
          nasrin,
        ),
      409,
    );
    expect(body.code).toBe('stale_record');
  });
});

describe('guardians', () => {
  const contact = {
    kind: 'contact_request',
    message: 'Please call the class teacher this week.',
    answerBy: '2026-11-19',
  };
  const revoke = (studentId: string) =>
    change((all) => {
      for (const link of all.guardianLinks) {
        if (link.studentId === studentId) link.status = 'revoked';
      }
    });

  it('are told only from the level the policy names', async () => {
    const kase = await reported();
    await refused(() => step(kase.summary.id, 'contacts', contact, nasrin));
  });

  it('read, acknowledge and answer about their own child', async () => {
    const { summary } = await atClassTeacher();
    await done(summary.id, 'contacts', contact, nasrin);
    const child = await about(tahmidId);
    expect(child.contacts[0]).toMatchObject({ message: contact.message, acknowledgedAt: null });
    expect(JSON.stringify(child)).not.toMatch(/essay|usr_|level|internalNote/i);
    const path = `/me/discipline/contacts/${child.contacts[0]!.id}/acknowledgement`;
    expect((await post(path, { note: 'I will call.' }, guardian)).status).toBe(200);
    expect((await post(path, { note: 'I will call.' }, guardian)).status).toBe(200);
    const seen = await caseOf(summary.id, nasrin);
    expect(seen.contacts[0]!.acknowledgements).toHaveLength(1);
    expect(seen.contacts[0]!.state).toBe('acknowledged');
    // The student has no page about it yet.
    await refused(() => get('/me/discipline', student), 403);
  });

  it('are asked to a meeting that is confirmed, held and recorded', async () => {
    const { summary } = await atClassTeacher();
    const asked = await done(summary.id, 'meetings', { purpose: 'A talk about help.' }, nasrin);
    const id = asked.meetings[0]!.id;
    await refused(
      () => step(summary.id, 'resolution', { outcome: 'improved', reason: 'x' }, nasrin),
      409,
    );
    const time = { date: today, startsAt: '13:30', endsAt: '14:00', place: 'Room 12', reason: '' };
    await done(summary.id, `meetings/${id}/schedule`, time, nasrin);
    const [meeting] = (await about(tahmidId)).meetings;
    const answer = (body: object) =>
      post(
        `/me/discipline/meetings/${id}/answer`,
        { version: meeting!.version, ...body },
        guardian,
      );
    await refused(() => answer({ answer: 'other_time', note: '' }), 422);
    expect((await answer({ answer: 'confirmed', note: '' })).status).toBe(200);
    const held = await done(
      summary.id,
      `meetings/${id}/outcome`,
      {
        attended: true,
        guardianIds: ['usr_shirin'],
        outcome: 'A quiet place to study was agreed.',
        internalNote: 'Only for staff.',
        followUp: 'We look again next week.',
      },
      nasrin,
    );
    expect(held.meetings[0]!.status).toBe('completed');
    const read = JSON.stringify(await about(tahmidId));
    expect(read).toContain('A quiet place to study');
    expect(read).not.toContain('Only for staff');
    // The teacher who reported it follows the case, without the talk with the family.
    const limited = await caseOf(summary.id, sadia);
    expect(limited).toMatchObject({ limited: true, meetings: [], contacts: [], interventions: [] });
    expect(JSON.stringify(limited)).not.toContain('Only for staff');
  });

  it('who do not answer change nothing for the student', async () => {
    const { summary } = await atClassTeacher();
    const sent = await done(summary.id, 'contacts', contact, nasrin);
    clock.now = clock.now.replace(today, '2026-11-20');
    const later = await caseOf(summary.id, nasrin);
    expect(later.contacts[0]!.state).toBe('no_answer');
    expect(later.warning).toEqual(sent.warning);
    expect(later.summary).toMatchObject({ level: 2, mayMoveUp: null });
    expect((await report(month)).contacts.noAnswer).toBeGreaterThan(0);
  });

  it('are not told the same thing twice while it waits', async () => {
    const { summary } = await atClassTeacher();
    const notes = () =>
      data().notifications.filter((row) => JSON.stringify(row).includes('usr_shirin')).length;
    await done(summary.id, 'contacts', contact, nasrin);
    const before = notes();
    await refused(() => step(summary.id, 'contacts', contact, nasrin), 409);
    expect(notes()).toBe(before);
  });

  it('read nothing any more once their link has ended', async () => {
    const { summary } = await atClassTeacher();
    await done(summary.id, 'contacts', contact, nasrin);
    const [message] = (await about(tahmidId)).contacts;
    const bell = async () =>
      ((await get('/notifications', guardian)).body as { target: string }[]).filter(
        ({ target }) => target === 'school_messages',
      ).length;
    expect(await bell()).toBeGreaterThan(0);
    revoke(tahmidId);
    // The other child stays, with exactly its own messages.
    const left = await messages();
    expect(left.map(({ child }) => child.id)).toEqual(['std_rajarbag_s001']);
    expect(JSON.stringify(left)).not.toContain(contact.message);
    expect(await bell()).toBe(0);
    await refused(
      () => post(`/me/discipline/contacts/${message!.id}/acknowledgement`, { note: '' }, guardian),
      404,
    );
    const { body } = await refused(
      () => step(summary.id, 'meetings', { purpose: 'A talk.' }, nasrin),
      409,
    );
    expect(Object.values(body.fields!)).toEqual(['nobody']);
  });

  it('never find the message of another family', async () => {
    const other = data().disciplineCases.find((row) => row.contacts.length > 0)!;
    expect(other.studentId).not.toBe(tahmidId);
    await refused(
      () =>
        post(
          `/me/discipline/contacts/${other.contacts[0]!.id}/acknowledgement`,
          { note: '' },
          guardian,
        ),
      404,
    );
  });
});

describe('who may do what', () => {
  it('does not know a case of another school', async () => {
    const kase = await reported();
    for (const account of ['usr_farhana', 'usr_mahbub']) {
      const answer = await get(`/discipline/cases/${kase.summary.id}`, {
        account,
        tenant: 'shapla',
      });
      expect([401, 403, 404]).toContain(answer.status);
    }
  });

  it('shows a teacher only the cases of the own classes', async () => {
    const { body } = await get('/discipline/cases?page=1&pageSize=50', delwar);
    const sections = body.items.map((item: { section: { id: string } }) => item.section.id);
    expect(sections.length).toBeGreaterThan(0);
    expect(sections).not.toContain('c8-c');
    expect(sections).not.toContain('c9-b');
  });

  it('gives a substitute the class for the lesson, and takes it back when it is cancelled', async () => {
    const { days } = (await get(`/schedule?from=${today}&to=${today}&sectionId=c9-b`)).body;
    const lesson = days[0].lessons.find(
      (item: { subject: { id: string } }) => item.subject.id === 'mathematics',
    );
    clock.now = '2026-11-17T11:30:00+06:00';
    change((all) => {
      all.covers.push({
        id: 'cover-discipline',
        version: 1,
        status: 'assigned',
        date: today,
        sectionId: 'c9-b',
        subjectId: 'mathematics',
        roomId: null,
        startsAt: lesson.startsAt,
        endsAt: lesson.endsAt,
        regularTeacherId: 'usr_nasrin',
        teacherId: 'usr_kaniz',
        reason: 'Training',
        assignedById: 'usr_farhana',
        assignedAt: '2026-11-16T10:00:00+06:00',
      });
    });
    const asKaniz = (more = {}) =>
      post(
        '/discipline/incidents',
        incident({ subjectId: 'mathematics', lessonId: lesson.id, task: null, ...more }),
        kaniz,
      );
    const covered = await asKaniz();
    change((all) => {
      all.covers.find((row) => row.id === 'cover-discipline')!.status = 'cancelled';
    });
    await refused(() => asKaniz({ description: 'Something else.' }), 404);
    expect(covered.status).toBe(201);
  });

  it('ends with the day a delegation ends', async () => {
    await delegate('kamrul', { kind: 'sections', sectionIds: ['c9-b'] }, ['discipline.view']);
    const kamrul = { account: 'usr_kamrul' };
    const kase = await reported();
    expect((await get(`/discipline/cases/${kase.summary.id}`, kamrul)).status).toBe(200);
    clock.now = clock.now.replace(today, '2027-01-01');
    const { status } = await get(`/discipline/cases/${kase.summary.id}`, kamrul);
    expect([403, 404]).toContain(status);
  });

  it('exports only for those who may, and writes it down', async () => {
    const all = {
      from: '2026-11-01',
      to: '2026-11-30',
      state: null,
      level: null,
      yearId: null,
      campusId: null,
      shiftId: null,
      classId: null,
      sectionId: null,
    };
    await refused(() => post('/discipline/exports', all, nasrin), 403);
    const { status, body } = await post('/discipline/exports', all, nurjahan);
    expect(status).toBe(200);
    expect(body.rows.length).toBeGreaterThan(0);
    expect(body.rows.every((row: { shift: { id: string } }) => row.shift.id === 'morning')).toBe(
      true,
    );
    expect(data().audit[0]).toMatchObject({ resource: 'discipline_export' });
  });

  it('keeps names of students out of the notifications', async () => {
    await atPrincipal();
    const names = data().students.map((row) => studentName(data(), row).en);
    for (const caller of [nasrin, sadia, nurjahan, principal]) {
      const list = JSON.stringify((await get('/notifications', caller)).body);
      const discipline = JSON.stringify(
        JSON.parse(list).filter((item: { target: string }) => item.target === 'discipline'),
      );
      for (const name of names) expect(discipline).not.toContain(name);
    }
  });

  it('corrects the record by a second person, and never loses the first words', async () => {
    const kase = await reported();
    const asked = await done(
      kase.summary.id,
      'corrections',
      { category: 'homework', description: 'Half of the essay was missing.', reason: 'Mistake.' },
      sadia,
    );
    const path = `corrections/${asked.corrections[0]!.id}/decision`;
    await refused(() => step(kase.summary.id, path, { decision: 'approved', note: '' }, sadia));
    const after = await done(
      kase.summary.id,
      path,
      { decision: 'approved', note: 'Checked.' },
      nasrin,
    );
    expect(after.incident.description).toBe('Half of the essay was missing.');
    expect(after.incident.recorded.description).toBe(kase.incident.description);
  });
});

describe('clearance', () => {
  const decide = async (path: string, body: object, caller = principal) =>
    post(
      `/discipline/clearance/${tahmidId}/${path}`,
      {
        version: (await clearanceOf(tahmidId)).version,
        submissionKey: newKey(),
        reason: 'Looked at everything.',
        ...body,
      },
      caller,
    );

  it('asks for a review and never restricts on its own', async () => {
    await atPrincipal();
    expect(await clearanceOf(tahmidId)).toMatchObject({ state: 'review_required', history: [] });
    clock.now = clock.now.replace(today, '2026-12-20');
    expect((await clearanceOf(tahmidId)).state).toBe('review_required');
  });

  it('restricts only under an approved rule of the school', async () => {
    await atPrincipal();
    expect((await decide('review', {})).status).toBe(200);
    const no = await refused(() => decide('decision', { decision: 'restrict' }));
    expect(Object.values(no.body.fields!)).toEqual(['policy_forbids_restriction']);
    rules((warnings) => (warnings.allowRestriction = true), true);
    await refused(() => decide('decision', { decision: 'restrict' }));
    rules((warnings) => (warnings.allowRestriction = true));
    const answer = await decide('decision', { decision: 'restrict' });
    expect(answer.status).toBe(200);
    expect(answer.body.state).toBe('restricted');
    await refused(() => decide('override', {}, nurjahan), 403);
    const freed = await decide('override', {});
    expect(freed.body.state).toBe('cleared_by_override');
    expect(freed.body.history).toHaveLength(3);
    expect(data().audit[0]!.resourceId).toBeTruthy();
  });

  it('refuses people without the right', async () => {
    await atPrincipal();
    await refused(() => get('/discipline/clearance', nasrin), 403);
    await refused(() => decide('decision', { decision: 'clear' }, nasrin), 403);
  });
});

describe('figures', () => {
  it('match the records, by week and by month', async () => {
    const before = await report(month);
    const kase = await atClassTeacher();
    const after = await report(month);
    expect(after.incidents).toBe(before.incidents + 1);
    expect(after.open).toBe(before.open + 1);
    expect(after.tasks.incomplete).toBe(before.tasks.incomplete + 1);
    const level = (from: typeof before) =>
      from.escalations.find((row: { level: number }) => row.level === 2)?.count ?? 0;
    expect(level(after)).toBe(level(before) + 1);
    const rows = data().disciplineCases.filter(
      ({ incident: { occurredOn } }) => occurredOn >= '2026-11-01' && occurredOn <= '2026-11-30',
    );
    expect(after.incidents).toBe(rows.length);
    const sum = after.weeks.reduce(
      (total: number, week: { incidents: number }) => total + week.incidents,
      0,
    );
    expect(sum).toBe(after.incidents);
    const week = await report('from=2026-11-15&to=2026-11-21');
    expect(week.incidents).toBe(
      rows.filter(({ incident: { occurredOn } }) => occurredOn >= '2026-11-15').length,
    );
    expect(kase.summary.level).toBe(2);
  });

  it('say nothing about work that nobody verified', async () => {
    const empty = await report('from=2026-01-01&to=2026-01-31');
    expect(empty).toMatchObject({ incidents: 0, completionPercent: null });
  });

  it('stay inside the reach of the reader', async () => {
    const whole = await report(month);
    const morning = await report(month, nurjahan);
    const day = await report(month, assistant);
    expect(morning.incidents + day.incidents).toBe(whole.incidents);
    // A class teacher counts the own section, not the other classes with the same subject.
    const own = await report(month, nasrin);
    expect(own.sections.map((row: { section: { id: string } }) => row.section.id)).toEqual([
      'c9-b',
    ]);
    await refused(() => get(`/discipline/reports?${month}`, golam), 403);
  });
});

describe('answers follow the contract', () => {
  it('for cases, meetings, reports and clearance', async () => {
    const { summary } = await atAssistantHead();
    const reads: [string, string, object][] = [
      ['/discipline/overview', '/discipline/overview', nasrin],
      ['/discipline/courses', '/discipline/courses', nasrin],
      ['/discipline/courses/c9-b?date=2026-11-17', '/discipline/courses/{sectionId}', nasrin],
      ['/discipline/cases?page=1&pageSize=50', '/discipline/cases', admin],
      [`/discipline/cases/${summary.id}`, '/discipline/cases/{caseId}', nurjahan],
      [`/discipline/cases/${summary.id}`, '/discipline/cases/{caseId}', sadia],
      ['/discipline/tasks?page=1&pageSize=20', '/discipline/tasks', nasrin],
      ['/discipline/meetings?page=1&pageSize=20', '/discipline/meetings', admin],
      [`/discipline/reports?${month}`, '/discipline/reports', admin],
      ['/discipline/clearance?page=1&pageSize=20', '/discipline/clearance', principal],
      [`/students/${tahmidId}/discipline`, '/students/{studentId}/discipline', admin],
      ['/me/discipline', '/me/discipline', guardian],
    ];
    for (const [url, path, caller] of reads) {
      const { status, body } = await get(url, caller);
      expect(status, url).toBe(200);
      expectToMatch(body, path, 'get', 200);
    }
  });
});
