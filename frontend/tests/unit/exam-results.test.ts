// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { setUpMockApi } from './mock-api';
import {
  admin,
  change,
  data,
  get,
  golam,
  guardian,
  nasrin,
  post,
  refused,
  student,
} from './phase-03';
import { mahbub, sadia } from './phase-04';
import { nurjahan } from './phase-05';
import {
  examStep,
  key,
  model,
  october,
  ok,
  physicsTest,
  rafiqul,
  resultsOf,
  tahmidId,
} from './phase-06';

setUpMockApi();

const publish = (id: string, caller = rafiqul) =>
  examStep(id, 'results/publication', { note: '' }, caller);
const english = 'sub_oct_c9_english';
const part = `oct_c9_english_written`;

const ask = async (more: object = {}, caller = sadia) => {
  const [version] = data()
    .exams.find((row) => row.id === october)!
    .results.slice(-1);
  const student = version!.students.find((item) => item.section.id === 'c9-a')!;
  const own = student.subjects.find((item) => item.examSubjectId === english)!;
  return post(
    `/examinations/exams/${october}/results/corrections`,
    {
      submissionKey: key(),
      resultVersion: version!.version,
      studentId: student.student.id,
      examSubjectId: english,
      componentId: part,
      state: 'present',
      marks: own.components[0]!.marks === 30 ? 29 : 30,
      reason: 'One page was overlooked',
      ...more,
    },
    caller,
  );
};
const decide = (id: string, decision: string, caller = mahbub, note = 'Checked') =>
  post(
    `/examinations/corrections/${id}/decision`,
    { version: 1, submissionKey: key(), decision, note },
    caller,
  );

describe('publishing results', () => {
  it('needs every register approved', async () => {
    const answer = await refused(() => publish(model), 409);
    expect(answer.body.fields).toEqual({ results: 'not_submitted' });
    const { blocks, ready, version } = await resultsOf(model, rafiqul);
    expect({ ready, version }).toEqual({ ready: false, version: null });
    expect(blocks.map((item) => item.code)).toEqual(
      expect.arrayContaining(['not_submitted', 'not_verified', 'not_approved', 'open_adjustments']),
    );
  });

  it('is done by the examination office, and not by whoever approved the marks', async () => {
    await refused(() => publish(physicsTest, golam), 403);
    const approver = await refused(() => publish(physicsTest, mahbub), 409);
    expect(approver.body.fields).toEqual({ results: 'approved_it' });
    const done = await ok(publish(physicsTest));
    expect(done).toMatchObject({ version: 1, may: { publish: false } });
    expect((await refused(() => publish(physicsTest), 409)).body.fields).toEqual({
      results: 'already_published',
    });
  });

  it('is stopped by a class list that changed after the marks were approved', async () => {
    change((all) => {
      const row = all.marksRegisters.find((item) => item.examId === physicsTest)!;
      row.submissions[0]!.entries.pop();
    });
    const answer = await refused(() => publish(physicsTest), 409);
    expect(answer.body.fields).toEqual({ results: 'roster_changed' });
  });

  it('freezes everything the results came from', async () => {
    await ok(publish(physicsTest));
    const before = await resultsOf(physicsTest, rafiqul);
    change((all) => {
      const register = all.marksRegisters.find((item) => item.examId === physicsTest)!;
      for (const entry of register.submissions[0]!.entries) {
        for (const mark of entry.components) mark.marks = 0;
      }
      const exam = all.exams.find((item) => item.id === physicsTest)!;
      exam.config.subjects[0]!.components[0]!.maxMarks = 5;
      const { grading } = all.policies.grading[0]!;
      grading!.templates[0]!.passPercent = 99;
      grading!.examinations!.absent = 'zero';
      for (const link of all.enrollments) link.roll += 50;
    });
    const after = await resultsOf(physicsTest, rafiqul);
    expect(after.students).toEqual(before.students);
    expect(after.policy).toEqual(before.policy);
  });

  it('leaves an open student incomplete, without an invented grade', async () => {
    const { students } = await resultsOf(model, rafiqul);
    const open = students.filter((item) => item.status === 'incomplete');
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((item) => item.gpa === null && item.grade === null)).toBe(true);
  });
});

describe('who reads results', () => {
  it('sees provisional results only in the office', async () => {
    await refused(() => get(`/examinations/exams/${model}/results`, nurjahan), 404);
    await refused(() => get(`/examinations/exams/${model}/results`, golam), 403);
    expect((await resultsOf(model, mahbub)).version).toBeNull();
  });

  it('gives a head and a class teacher their own sections', async () => {
    const sections = async (caller: typeof mahbub) =>
      (await resultsOf(october, caller)).sections.map((item) => item.section.id);
    expect(await sections(nurjahan)).toEqual(['c9-a', 'c9-b', 'c10-a']);
    expect(await sections({ account: 'usr_delwar' })).toEqual(['c10-a']);
    await refused(
      () => get(`/examinations/exams/${october}/results`, { account: 'usr_lutfor' }),
      404,
    );
  });

  it('exports only published results, only for the office, and writes it down', async () => {
    const path = (id: string) => `/examinations/exams/${id}/results/export`;
    const body = { version: null, sectionId: 'c9-b' };
    await refused(() => post(path(october), body, nurjahan), 403);
    await refused(() => post(path(model), body, rafiqul), 409);
    const file = await ok(post(path(october), body, rafiqul));
    expect(file.rows).toHaveLength(11);
    expect(file.rows[0]).toHaveLength(file.headers.length);
    expect(data().audit[0]).toMatchObject({ resource: 'exam_result', action: 'created' });
  });

  it('shows families the published version and nothing else', async () => {
    const own = await ok(get('/me/results', student));
    expect(own.map((item: { examId: string }) => item.examId)).toEqual([october, 'exm_half']);
    expect(JSON.stringify(own)).not.toMatch(/correction|byId|adjust|usr_/i);
    const child = await ok(get(`/me/children/${tahmidId}/results`, guardian));
    expect(child).toEqual(own);
    await refused(() => get('/me/results', guardian), 403);
    await refused(() => get('/me/results', rafiqul), 403);
    await refused(() => get(`/me/children/${tahmidId}/results`, student), 403);
    await refused(() => get('/me/children/std_rajarbag_c9-a_1/results', guardian), 404);
  });

  it('asks for the link of a guardian on every request', async () => {
    await ok(get(`/me/children/${tahmidId}/results`, guardian));
    change((all) => {
      for (const link of all.guardianLinks) {
        if (link.studentId === tahmidId) link.status = 'revoked';
      }
    });
    await refused(() => get(`/me/children/${tahmidId}/results`, guardian), 404);
  });

  it('gives families no way to change anything', async () => {
    for (const caller of [student, guardian]) {
      await refused(() => publish(physicsTest, caller), 403);
      await refused(() => ask({}, caller), 403);
      await refused(() => decide('rco_2', 'approved', caller), 403);
      await refused(() => get('/examinations/corrections', caller), 403);
    }
  });
});

describe('correcting a published result', () => {
  it('makes a new version and leaves the old one as it was', async () => {
    const before = await resultsOf(october, rafiqul);
    const request = await ok(ask(), 201);
    expect(request.status).toBe('requested');
    expect((await resultsOf(october, rafiqul)).version).toBe(2);
    const done = await ok(decide(request.id, 'approved'));
    expect(done).toMatchObject({ status: 'approved', newVersion: 3 });
    const after = await resultsOf(october, rafiqul);
    expect(after.version).toBe(3);
    const of = (view: typeof after) =>
      view.students
        .find((item) => item.student.id === request.student.id)!
        .subjects.find((item) => item.examSubjectId === english)!.components[0]!.marks;
    expect(of(after)).toBe(request.after.marks);
    expect((await resultsOf(october, rafiqul, '?version=2')).students).toEqual(before.students);
    // Nobody else's result moved.
    expect(after.students.filter((item) => item.student.id !== request.student.id)).toEqual(
      before.students.filter((item) => item.student.id !== request.student.id),
    );
    // And the register still holds what the teacher handed in.
    const register = data().marksRegisters.find(
      (row) => row.examSubjectId === english && row.sectionId === 'c9-a',
    )!;
    const entry = register.submissions[0]!.entries.find(
      (item) => item.studentId === request.student.id,
    )!;
    expect(entry.components[0]!.marks).toBe(request.before.marks);
  });

  it('is asked for by a teacher of that subject, in time and with a reason', async () => {
    await refused(() => ask({}, golam), 403);
    await refused(() => ask({}, rafiqul), 403);
    await refused(() => ask({ reason: ' ' }), 422);
    await refused(() => ask({ marks: 31 }), 422);
    expect((await refused(() => ask({ resultVersion: 1 }), 409)).body.code).toBe('stale_record');
    await ok(ask(), 201);
    expect((await refused(() => ask(), 409)).body.fields).toEqual({
      correction: 'already_requested',
    });
    change((all) => {
      all.exams.find((row) => row.id === october)!.results[0]!.publishedAt =
        '2026-10-30T10:00:00+06:00';
    });
    expect((await refused(() => ask({ marks: 1 }), 409)).body.fields).toEqual({
      results: 'too_late',
    });
  });

  it('is decided by the role in the approval policy, once, and never by whoever asked', async () => {
    await refused(() => decide('rco_2', 'approved', sadia), 403);
    await refused(() => decide('rco_2', 'approved', admin), 403);
    await refused(() => decide('rco_2', 'rejected', mahbub, ' '), 422);
    change((all) => {
      all.resultCorrections.find((row) => row.id === 'rco_2')!.requestedById = 'usr_mahbub';
    });
    expect((await refused(() => decide('rco_2', 'approved'), 409)).body.fields).toEqual({
      correction: 'own_request',
    });
    change((all) => {
      all.resultCorrections.find((row) => row.id === 'rco_2')!.requestedById = 'usr_sadia';
    });
    await ok(decide('rco_2', 'rejected'));
    expect((await refused(() => decide('rco_2', 'approved'), 409)).status).toBe(409);
    expect((await resultsOf(october, rafiqul)).version).toBe(2);
  });

  it('waits for a second approver where the school asks for one', async () => {
    change((all) => {
      for (const { approvals } of all.policies.approvals) {
        const rule = approvals!.rules.find((item) => item.kind === 'result_correction')!;
        rule.secondApprover = 'school_admin';
      }
    });
    const first = await ok(decide('rco_2', 'approved'));
    expect(first).toMatchObject({ status: 'requested', newVersion: null });
    // Mahbub is school administrator as well, and still counts only once.
    const again = (caller: typeof mahbub) =>
      post(
        '/examinations/corrections/rco_2/decision',
        { version: 2, submissionKey: key(), decision: 'approved', note: '' },
        caller,
      );
    await refused(() => again(mahbub), 409);
    expect(await ok(again(admin))).toMatchObject({ status: 'approved', newVersion: 3 });
  });

  it('is refused when the mark has changed since', async () => {
    const request = await ok(ask({ marks: 1 }), 201);
    change((all) => {
      const version = all.exams.find((row) => row.id === october)!.results.at(-1)!;
      const item = version.students.find((row) => row.student.id === request.student.id)!;
      item.subjects.find((row) => row.examSubjectId === english)!.components[0]!.marks = 2;
    });
    expect((await refused(() => decide(request.id, 'approved'), 409)).body.fields).toEqual({
      correction: 'changed_since',
    });
  });

  it('is visible to those it concerns', async () => {
    const ids = async (caller: typeof mahbub) =>
      (await ok(get('/examinations/corrections', caller))).items.map(
        (item: { id: string }) => item.id,
      );
    expect(await ids(sadia)).toEqual(['rco_2']);
    expect(await ids(mahbub)).toEqual(['rco_2', 'rco_1']);
    expect(await ids(golam)).toEqual([]);
    expect(await ids(nasrin)).toEqual(['rco_2', 'rco_1']);
  });
});
