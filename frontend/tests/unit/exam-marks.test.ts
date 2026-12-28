// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { MarksDraftInput, MarksRegister } from '@/api/types';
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
  put,
  refused,
  student,
} from './phase-03';
import { kaniz, mahbub, sadia } from './phase-04';
import { nurjahan } from './phase-05';
import { key, markStep, ok, rafiqul, registerId, registerOf, saveMarks } from './phase-06';

setUpMockApi();

const lutfor = { account: 'usr_lutfor' };
const mathsB = registerId('model', 'c9', 'mathematics', 'c9-b');
const mathsA = registerId('model', 'c9', 'mathematics', 'c9-a');
const englishA = registerId('model', 'c9', 'english', 'c9-a');
const englishB = registerId('model', 'c9', 'english', 'c9-b');
const physicsA = registerId('model', 'c9', 'physics', 'c9-a');
const physicsB = registerId('model', 'c9', 'physics', 'c9-b');
const banglaB = registerId('model', 'c9', 'bangla', 'c9-b');
const religionA = registerId('model', 'c9', 'religion', 'c9-a');

/** The register with one mark of the first student replaced. */
const withFirst = (register: MarksRegister, mark: object): MarksDraftInput['entries'] => [
  {
    studentId: register.entries[0]!.student.id,
    components: [
      { componentId: register.components[0]!.id, state: 'present', marks: 1, ...mark },
    ] as MarksDraftInput['entries'][number]['components'],
  },
];

describe('entering marks', () => {
  it('is only for the teacher who is responsible for the register', async () => {
    await ok(saveMarks(mathsB, nasrin));
    const { summary } = await registerOf(mathsB, nasrin);
    const body = { version: summary.version, entries: [] };
    const path = `/examinations/marks/${mathsB}/draft`;
    // A teacher of the same section, in another subject, does not even learn that it exists.
    await refused(() => put(path, body, sadia), 404);
    await refused(() => put(path, body, rafiqul), 403);
    await refused(() => put(path, body, admin), 403);
    await refused(() => put(path, body, student), 403);
    await refused(() => put(path, body, guardian), 403);
  });

  it('tells a missing mark from a zero and from an absence', async () => {
    const register = await registerOf(mathsB, nasrin);
    expect(register.summary.counts).toMatchObject({ students: 11, missing: 11, complete: 0 });
    expect(register.entries[0]!.result).toMatchObject({ status: 'incomplete', grade: null });
    const [first, second] = register.entries;
    const all = (state: string, marks: number | null) =>
      register.components.map((item) => ({ componentId: item.id, state, marks }));
    const saved = await ok(
      saveMarks(mathsB, nasrin, {
        entries: [
          { studentId: first!.student.id, components: all('present', 0) },
          { studentId: second!.student.id, components: all('absent', null) },
        ] as MarksDraftInput['entries'],
      }),
    );
    expect(saved.summary.counts).toMatchObject({ missing: 9, complete: 2, absent: 1 });
    expect(saved.entries[0].result).toMatchObject({ status: 'failed', total: 0 });
    // The demonstration policy says that an absence fails the subject.
    expect(saved.entries[1].result.status).toBe('failed');
    expect(saved.entries[2].result.status).toBe('incomplete');
  });

  it.each<[string, object, string]>([
    ['below zero', { marks: -1 }, 'number'],
    ['above the most', { marks: 71 }, 'above_max'],
    ['too many decimals', { marks: 10.125 }, 'precision'],
    ['no number at all', { marks: '12' }, 'number'],
    ['a number beside an absence', { state: 'absent', marks: 3 }, 'not_with_state'],
    [
      'an exemption the policy does not know',
      { state: 'exempt', marks: null },
      'exempt_not_allowed',
    ],
  ])('refuses %s, beside the mark', async (_, mark, code) => {
    const register = await registerOf(mathsB, nasrin);
    const answer = await refused(
      () => saveMarks(mathsB, nasrin, { entries: withFirst(register, mark) }),
      422,
    );
    expect(answer.body.fields).toEqual({ 'entries.0.components.0.marks': code });
  });

  it('refuses students of other sections, and nobody twice', async () => {
    const register = await registerOf(mathsB, nasrin);
    const other = await registerOf(mathsA, nasrin);
    const [entry] = withFirst(register, {});
    const save = (entries: MarksDraftInput['entries']) =>
      refused(() => saveMarks(mathsB, nasrin, { entries }), 422);
    const foreign = await save([{ ...entry!, studentId: other.entries[0]!.student.id }]);
    expect(foreign.body.fields).toEqual({ 'entries.0.studentId': 'not_in_section' });
    const twice = await save([entry!, entry!]);
    expect(twice.body.fields).toEqual({ 'entries.1.studentId': 'twice' });
  });

  it('refuses a draft somebody else has already changed', async () => {
    const register = await registerOf(mathsB, nasrin);
    await ok(saveMarks(mathsB, nasrin));
    const answer = await put(
      `/examinations/marks/${mathsB}/draft`,
      { version: register.summary.version, entries: withFirst(register, {}) },
      nasrin,
    );
    expect(answer.body.code).toBe('stale_record');
  });

  it('keeps to the dates, except for a register that came back', async () => {
    change((all) => {
      all.exams.find((row) => row.id === 'exm_model')!.config.marksCloseOn = '2026-11-16';
    });
    const late = await refused(() => saveMarks(mathsB, nasrin), 409);
    expect(late.body.fields).toEqual({ register: 'closed' });
    await ok(saveMarks(physicsB, golam, { marks: 9 }));
    change((all) => {
      all.exams.find((row) => row.id === 'exm_model')!.config.marksOpenOn = '2026-11-18';
    });
    const early = await refused(() => saveMarks(mathsB, nasrin), 409);
    expect(early.body.fields).toEqual({ register: 'not_open' });
  });

  it('hands in only complete marks, once, and then freezes them with the class list', async () => {
    const open = await refused(() => markStep(englishB, 'submission', {}, sadia), 409);
    expect(open.body.fields).toEqual({ register: 'missing' });
    await ok(saveMarks(englishB, sadia, { marks: 55 }));
    const { summary } = await registerOf(englishB, sadia);
    const body = { version: summary.version, submissionKey: key() };
    const path = `/examinations/marks/${englishB}/submission`;
    const first = await ok(post(path, body, sadia));
    const again = await ok(post(path, body, sadia));
    expect(again.summary).toEqual(first.summary);
    expect(data().marksRegisters.find((row) => row.id === englishB)!.submissions).toHaveLength(1);
    const after = await refused(() => saveMarks(englishB, sadia), 409);
    expect(after.body.fields).toEqual({ register: 'submitted' });
  });
});

describe('verifying', () => {
  it('is done by the controller, never by whoever entered the marks', async () => {
    // Nasrin is a controller as well, and may check what others handed in.
    const own = await refused(() => markStep(mathsA, 'verification', { note: '' }, nasrin), 409);
    expect(own.body.fields).toEqual({ register: 'own_marks' });
    await ok(markStep(englishA, 'verification', { note: '' }, nasrin));
    await refused(() => markStep(mathsA, 'verification', { note: '' }, golam), 403);
    const done = await ok(markStep(mathsA, 'verification', { note: 'Seen' }, rafiqul));
    expect(done.summary.state).toBe('verified');
  });

  it('stops when the class list has changed', async () => {
    change((all) => {
      const row = all.marksRegisters.find((item) => item.id === mathsA)!;
      row.submissions[0]!.entries.pop();
    });
    const answer = await refused(
      () => markStep(mathsA, 'verification', { note: '' }, rafiqul),
      409,
    );
    expect(answer.body.fields).toEqual({ register: 'has_issues' });
    const { issues } = await registerOf(mathsA, rafiqul);
    expect(issues.map((item) => item.code)).toContain('roster_changed');
  });

  it('sends marks back with a reason, and keeps what was handed in', async () => {
    await refused(() => markStep(englishA, 'return', { reason: ' ' }, rafiqul), 422);
    const back = await ok(markStep(englishA, 'return', { reason: 'Roll 3 is empty' }, rafiqul));
    expect(back.summary).toMatchObject({ state: 'draft', returned: 'Roll 3 is empty' });
    const row = data().marksRegisters.find((item) => item.id === englishA)!;
    expect(row.submissions).toHaveLength(1);
    await ok(saveMarks(englishA, sadia, { marks: 40 }));
    await ok(markStep(englishA, 'submission', {}, sadia));
    const next = data().marksRegisters.find((item) => item.id === englishA)!;
    expect(next.submissions).toHaveLength(2);
    expect(next.submissions[0]).toEqual(row.submissions[0]);
  });
});

describe('moderation', () => {
  it('keeps the mark of the teacher beside the proposal', async () => {
    const { entries, components } = await registerOf(physicsA, rafiqul);
    const entry = entries[0]!;
    const part = components[0]!;
    const old = entry.components[0]!.marks!;
    const body = {
      studentId: entry.student.id,
      componentId: part.id,
      state: 'present',
      marks: old - 2,
      reason: 'Counted twice',
    };
    await refused(() => markStep(physicsA, 'adjustments', { ...body, marks: old }, rafiqul), 422);
    const waiting = await ok(markStep(physicsA, 'adjustments', body, rafiqul));
    expect(waiting.entries[0].components[0].marks).toBe(old);
    // While it waits, nobody approves the register.
    const no = await refused(() => markStep(physicsA, 'approval', { note: '' }, mahbub), 409);
    expect(no.body.fields).toEqual({ register: 'open_adjustment' });

    const [proposal] = waiting.adjustments;
    const decide = (caller: typeof mahbub, decision: string, note = '') =>
      post(
        `/examinations/marks/${physicsA}/adjustments/${proposal.id}/decision`,
        { version: 1, submissionKey: key(), decision, note },
        caller,
      );
    await refused(() => decide(rafiqul, 'approved'), 403);
    await refused(() => decide(mahbub, 'rejected'), 422);
    const done = await ok(decide(mahbub, 'approved', 'Right'));
    expect(done.entries[0].components[0].marks).toBe(old - 2);
    expect(done.entries[0].submitted[0].marks).toBe(old);
    expect(done.adjustments[0]).toMatchObject({ status: 'approved', reason: 'Counted twice' });
    expect((await refused(() => decide(nurjahan, 'approved'), 409)).body.fields).toEqual({
      adjustment: 'already_decided',
    });
  });

  it('holds a register back until the proposal is decided', async () => {
    const register = await registerOf(banglaB, mahbub);
    expect(register.summary.openAdjustments).toBe(1);
    await refused(() => markStep(banglaB, 'approval', { note: '' }, mahbub), 409);
    await refused(() => markStep(banglaB, 'return', { reason: 'x' }, mahbub), 409);
  });
});

describe('approving', () => {
  it('needs a role of the policy, for that part of the school', async () => {
    await refused(() => markStep(physicsA, 'approval', { note: '' }, rafiqul), 403);
    // Head of the day shift. The section belongs to the morning.
    await refused(() => markStep(physicsA, 'approval', { note: '' }, lutfor), 404);
    // The office holds the permission, but the policy does not name it.
    await refused(() => markStep(physicsA, 'approval', { note: '' }, admin), 403);
    const done = await ok(markStep(physicsA, 'approval', { note: '' }, nurjahan));
    expect(done.summary.state).toBe('approved');
    await refused(() => markStep(physicsA, 'approval', { note: '' }, mahbub), 409);
  });

  it('needs two different persons where the examination says so', async () => {
    change((all) => {
      all.exams.find((row) => row.id === 'exm_model')!.config.approvalsNeeded = 2;
    });
    const first = await ok(markStep(physicsA, 'approval', { note: '' }, mahbub));
    expect(first.summary).toMatchObject({ state: 'verified', approvals: 1 });
    const same = await refused(() => markStep(physicsA, 'approval', { note: '' }, mahbub), 409);
    expect(same.body.fields).toEqual({ register: 'already_approved' });
    const second = await ok(markStep(physicsA, 'approval', { note: '' }, nurjahan));
    expect(second.summary.state).toBe('approved');
  });

  it('refuses to approve on an old version', async () => {
    const body = { version: 1, submissionKey: key(), note: '' };
    const answer = await post(`/examinations/marks/${physicsA}/approval`, body, mahbub);
    expect(answer.body.code).toBe('stale_record');
  });
});

describe('who reads marks in progress', () => {
  it('is the teacher, the controller and, once handed in, the approver', async () => {
    const status = async (id: string, caller: typeof mahbub) =>
      (await get(`/examinations/marks/${id}`, caller)).status;
    expect(await status(religionA, kaniz)).toBe(200);
    // Nasrin is only class teacher and controller here. Sadia is neither.
    expect(await status(religionA, sadia)).toBe(404);
    expect(await status(physicsA, nurjahan)).toBe(200);
    expect(await status(physicsB, nurjahan)).toBe(404);
    expect(await status(physicsA, lutfor)).toBe(404);
    expect(await status(physicsA, student)).toBe(403);
    const list = await ok(get('/examinations/marks?pageSize=100', sadia));
    expect(new Set(list.items.map((item: { teacher: { id: string } }) => item.teacher.id))).toEqual(
      new Set(['usr_sadia']),
    );
  });

  it('goes to another teacher only through the office, with a reason', async () => {
    const give = (caller: typeof mahbub, teacherId: string) =>
      markStep(mathsB, 'assignment', { teacherId, reason: 'On leave' }, caller);
    await refused(() => give(nurjahan, 'usr_golam'), 403);
    await refused(() => give(rafiqul, 'usr_nasrin'), 422);
    await refused(() => give(rafiqul, 'usr_shirin'), 422);
    await ok(give(rafiqul, 'usr_golam'));
    await ok(saveMarks(mathsB, golam));
  });
});
