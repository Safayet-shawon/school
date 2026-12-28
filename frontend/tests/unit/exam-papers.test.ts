// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { PaperInput, QuestionInput } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { admin, data, get, golam, guardian, nasrin, post, put, refused, student } from './phase-03';
import { mahbub, sadia } from './phase-04';
import { nurjahan } from './phase-05';
import { annual, habibur, key, ok, rafiqul } from './phase-06';

setUpMockApi();

const [maths, english, physics, bangla] = ['qpr_1', 'qpr_2', 'qpr_3', 'qpr_4'] as const;
const path = (id: string, more = '') => `/examinations/question-papers/${id}${more}`;
const paperOf = (id: string, caller = rafiqul) => ok(get(path(id), caller));
const step = (id: string, name: string, more: object, caller = rafiqul) => {
  const { version } = data().papers.find((row) => row.id === id)!;
  return post(path(id, `/${name}`), { version, submissionKey: key(), ...more }, caller);
};
const question = (more: Partial<QuestionInput> = {}): QuestionInput => ({
  submissionKey: key(),
  subjectId: 'mathematics',
  classId: 'c9',
  chapterId: null,
  topic: 'Numbers',
  kind: 'short',
  marks: 5,
  difficulty: 'easy',
  text: 'Which number is one more than nine?',
  options: [],
  answer: 'Ten',
  guideline: '',
  ...more,
});
const add = (more: Partial<QuestionInput> = {}, caller = nasrin) =>
  post('/examinations/questions', question(more), caller);

describe('the question bank', () => {
  it('belongs to whoever teaches the subject in that class', async () => {
    const texts = async (caller: typeof golam) =>
      JSON.stringify(await ok(get('/examinations/questions?pageSize=100', caller)));
    expect(await texts(golam)).toContain('ত্বরণ');
    expect(await texts(golam)).not.toContain('water tower');
    await refused(() => add({}, golam), 403);
    for (const caller of [student, guardian, nurjahan]) {
      await refused(() => get('/examinations/questions', caller), 403);
    }
    // Delwar teaches mathematics in class 8, and physics in class 10. Neither is this one.
    expect((await add({}, { account: 'usr_delwar' })).status).toBe(403);
  });

  it('checks what a question needs', async () => {
    const fields = async (more: Partial<QuestionInput>) =>
      (await refused(() => add(more), 422)).body.fields;
    const options = (...correct: boolean[]) =>
      correct.map((item, index) => ({ text: `Choice ${index}`, correct: item }));
    expect(await fields({ kind: 'mcq', options: options(true) })).toEqual({ options: 'too_few' });
    expect(await fields({ kind: 'mcq', options: options(true, true) })).toEqual({
      options: 'one_correct',
    });
    expect(await fields({ options: options(true, false) })).toEqual({ options: 'only_mcq' });
    expect(await fields({ answer: '' })).toEqual({ answer: 'required' });
    expect(await fields({ chapterId: 'chapter-physics-c9-heat' })).toEqual({
      chapterId: 'unknown',
    });
    expect(await fields({ marks: 1.005 })).toEqual({ marks: 'precision' });
  });

  it('keeps every revision and points at questions with the same words', async () => {
    const first = await ok(add(), 201);
    const second = await ok(add({ text: 'Which number is one more than NINE' }), 201);
    expect(second.similar).toBe(1);
    const change = (more: object, caller = nasrin) =>
      put(
        `/examinations/questions/${first.id}`,
        { ...question({ text: 'What is nine plus one?' }), version: 1, ...more },
        caller,
      );
    const next = await ok(change({}));
    expect(next.revisions.map((row: { text: string }) => row.text)).toEqual([
      'What is nine plus one?',
      'Which number is one more than nine?',
    ]);
    expect((await refused(() => change({}), 409)).body.code).toBe('stale_record');
    await refused(() => change({ version: undefined }), 422);
  });
});

describe('question papers', () => {
  it('are seen by the author and the reviewers, and by nobody else', async () => {
    await ok(get(path(physics), golam));
    await ok(get(path(physics), rafiqul));
    for (const caller of [sadia, habibur]) await refused(() => get(path(physics), caller), 404);
    for (const caller of [student, guardian, nurjahan]) {
      await refused(() => get(path(physics), caller), 403);
      await refused(() => post(path(physics, '/access'), { kind: 'print' }, caller), 403);
    }
    const list = await ok(get('/examinations/question-papers', sadia));
    expect(list.items.map((row: { id: string }) => row.id)).toEqual([english]);
  });

  it('go from draft to review, approval and lock, with a second pair of eyes', async () => {
    await refused(() => step(maths, 'submission', {}, rafiqul), 403);
    await ok(step(maths, 'submission', {}, nasrin));
    // Nasrin is a controller too, but this paper is hers.
    const own = await refused(
      () => step(maths, 'review', { decision: 'approved', note: '' }, nasrin),
      409,
    );
    expect(own.body.fields).toEqual({ paper: 'own_paper' });
    await refused(() => step(maths, 'review', { decision: 'rejected', note: '' }), 422);
    await refused(() => step(maths, 'lock', {}), 409);
    await ok(step(maths, 'review', { decision: 'approved', note: '' }));
    const locked = await ok(step(maths, 'lock', {}));
    expect(locked.summary.status).toBe('locked');
    const { content } = await paperOf(maths, nasrin);
    await refused(
      () =>
        put(
          path(maths),
          { ...content, version: locked.summary.version, submissionKey: key() },
          nasrin,
        ),
      409,
    );
  });

  it('keep the questions they were handed in with', async () => {
    const print = async () =>
      JSON.stringify(await ok(post(path(bangla, '/access'), { kind: 'print' }, rafiqul)));
    expect(await print()).toContain('আমার কল্পনার গ্রাম');
    const old = data().questions.find((row) => row.id === 'qst_b1')!.revisions[0]!.content;
    await ok(
      put(
        '/examinations/questions/qst_b1',
        { ...old, text: 'সম্পূর্ণ নতুন প্রশ্ন', version: 1, submissionKey: key() },
        habibur,
      ),
    );
    expect(await print()).toContain('আমার কল্পনার গ্রাম');
    expect(await print()).not.toContain('সম্পূর্ণ নতুন প্রশ্ন');
  });

  it('come back as a new revision, with the old one kept', async () => {
    await refused(() => step(bangla, 'revision', { reason: ' ' }, habibur), 422);
    const next = await ok(step(bangla, 'revision', { reason: 'A misprint' }, habibur));
    expect(next.summary).toMatchObject({ revision: 2, status: 'draft' });
    expect(next.revisions).toMatchObject([{ revision: 1, status: 'locked' }]);
  });

  it('find a question twice, a foreign one and marks that do not add up', async () => {
    const { content, summary } = await paperOf(maths, nasrin);
    const send = (items: object[], version = summary.version) => {
      const body: PaperInput = {
        ...content,
        version,
        submissionKey: key(),
        sections: [{ id: 's', title: 'All', instructions: '', items: items as never }],
      };
      return put(path(maths), body, nasrin);
    };
    const twice = await ok(
      send([
        { questionId: 'qst_m1', marks: 1 },
        { questionId: 'qst_m1', marks: 1 },
        { questionId: 'qst_m6', marks: 5 },
      ]),
    );
    expect(twice.problems.map((row: { code: string }) => row.code)).toEqual([
      'question_twice',
      'question_not_active',
      'marks_differ',
    ]);
    const other = await ok(send([{ questionId: 'qst_p1', marks: 100 }], twice.summary.version));
    expect(other.problems.map((row: { code: string }) => row.code)).toEqual(['wrong_subject']);
    await refused(() => send([{ questionId: 'qst_none', marks: 1 }], other.summary.version), 422);
    await ok(
      send(
        [
          { questionId: 'qst_m1', marks: 1 },
          { questionId: 'qst_m1', marks: 1 },
        ],
        other.summary.version,
      ),
    );
    const no = await refused(() => step(maths, 'submission', {}, nasrin), 409);
    expect(no.body.fields).toEqual({ paper: 'question_twice' });
  });

  it('write down who opened them, and give the answers only when asked', async () => {
    const open = (kind: string) => ok(post(path(physics, '/access'), { kind }, golam));
    expect(JSON.stringify(await open('print'))).not.toContain('১.৫ মি/সে²');
    expect(JSON.stringify(await open('answer_key'))).toContain('১.৫ মি/সে²');
    const { access } = await paperOf(physics);
    expect(access.map((row: { kind: string }) => row.kind)).toEqual([
      'opened_answer_key',
      'opened_print',
    ]);
    // The author does not read who else opened it.
    expect((await paperOf(physics, golam)).access).toEqual([]);
  });

  it('leave no words behind in the history, the news or the lists of others', async () => {
    await ok(step(maths, 'submission', {}, nasrin));
    await ok(step(english, 'review', { decision: 'rejected', note: 'Too long' }));
    const secret = /Mathematics, class 9|English, class 9|rainy day|water tower/;
    const places = [
      ['/audit?pageSize=100', admin],
      ['/activity', admin],
      ['/notifications', rafiqul],
      ['/notifications', sadia],
      ['/examinations/overview', mahbub],
      ['/examinations/overview', rafiqul],
      [`/examinations/exams/${annual}`, sadia],
      ['/me/examinations', sadia],
      ['/me/results', student],
    ] as const;
    for (const [place, caller] of places) {
      const { status, body } = await get(place, caller);
      expect(status, place).toBe(200);
      expect(JSON.stringify(body), place).not.toMatch(secret);
    }
    expect(JSON.stringify(data().notifications)).toContain('QP-26-001');
  });
});
