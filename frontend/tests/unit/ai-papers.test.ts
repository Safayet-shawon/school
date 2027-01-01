// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AiAnswerKey, AiJob, AiPaperDraft, Paper, Question } from '@/api/types';
import { pace } from '@/mocks/rules/ai-jobs';
import { setUpMockApi } from './mock-api';
import { data, get, post, put } from './phase-03';
import { annual, ok } from './phase-06';
import {
  chapter,
  draftsOf,
  finished,
  key,
  nasrin,
  newPaper,
  paperConfig,
  paperDraft,
  pass,
  rafiq,
  sadia,
  savePaper,
  setUpAiClock,
  step,
  refusal,
} from './phase-12';

setUpMockApi();
setUpAiClock();

const answersOf = (draft: AiPaperDraft) =>
  ok<AiAnswerKey>(post(`/ai/paper-drafts/${draft.id}/answer-access`, {}, nasrin));
const itemsIn = (draft: AiPaperDraft) => draft.sections.flatMap(({ items }) => items);
const reviewed = async (draft: AiPaperDraft) => ok<AiPaperDraft>(step('paper', draft, 'review'));
const mathsOfAnnual = 'sub_annual_c9_mathematics';

describe('Asking for a paper', () => {
  const ask = (more: object, caller = nasrin) =>
    post('/ai/paper-jobs', { ...paperConfig(), submissionKey: key(), ...more }, caller);

  it('names each choice that does not fit', async () => {
    const wrong = async (more: object) => (await ask(more)).body.fields;
    expect(await wrong({ chapterIds: [chapter('heat', 'physics')] })).toEqual({
      chapterIds: 'unknown',
    });
    expect(await wrong({ sectionId: 'c10-a' })).toEqual({ sectionId: 'unknown' });
    expect(await wrong({ examTypeId: 'ext_none' })).toEqual({ examTypeId: 'unknown' });
    expect(await wrong({ examId: 'exm_none', examSubjectId: 'x' })).toEqual({ examId: 'unknown' });
    expect(await wrong({ examId: annual, examSubjectId: 'sub_annual_c10_mathematics' })).toEqual({
      examSubjectId: 'other_subject',
    });
    expect(await wrong({ totalMarks: 25 })).toEqual({ totalMarks: 'parts_differ' });
    expect(
      await wrong({
        totalMarks: 50,
        parts: [{ kind: 'practical', count: 5, marksEach: 10 }],
      }),
    ).toEqual({ 'parts.0.kind': 'no_practical' });
    expect(data().aiJobs).toHaveLength(0);
  });

  it('refuses more questions than the chapters give', async () => {
    const { body } = await ask(
      {
        classId: 'c8',
        sectionId: null,
        subjectId: 'english',
        chapterIds: [chapter('speaking', 'english', 'c8')],
        totalMarks: 40,
        parts: [{ kind: 'mcq', count: 40, marksEach: 1 }],
      },
      sadia,
    );
    expect(body.fields).toEqual({ 'parts.0.count': 'not_enough' });
  });

  it('is only for a subject and a class somebody teaches', async () => {
    expect(refusal(await ask({}, sadia))).toBe('403 forbidden');
    expect(
      refusal(
        await ask(
          { classId: 'c10', sectionId: null, chapterIds: ['x'], subjectId: 'physics' },
          sadia,
        ),
      ),
    ).toBe('403 forbidden');
    expect((await ask({}, rafiq)).status).toBe(201);
  });
});

describe('A paper draft', () => {
  it('never carries an answer, and opening the key leaves a trace', async () => {
    const draft = await newPaper();
    const text = JSON.stringify(draft);
    expect(text).not.toMatch(/"correct"|"answer"|"guideline"/);
    expect(itemsIn(draft).every((item) => item.hasAnswer)).toBe(true);
    const keys = await answersOf(draft);
    expect(keys.answers).toHaveLength(16);
    for (const { guideline } of keys.answers) expect(text).not.toContain(guideline);
    expect(data().audit[0]).toMatchObject({
      resource: 'ai_answer_key',
      resourceId: draft.id,
      reason: 'opened',
    });
    expect([403, 404]).toContain(
      (await post(`/ai/paper-drafts/${draft.id}/answer-access`, {}, rafiq)).status,
    );
  });

  it('writes one question again and leaves the others alone', async () => {
    const draft = await newPaper();
    const target = draft.sections[1]!.items[2]!;
    const before = await answersOf(draft);
    const job = await ok<AiJob>(step('paper', draft, 'regeneration', { itemId: target.id }), 201);
    expect(job).toMatchObject({ kind: 'question_regeneration', credits: 1 });
    // While it runs nobody can write over the same draft.
    const open = await paperDraft(draft.id);
    expect(open).toMatchObject({ runningJobId: job.id, may: { edit: false, review: false } });
    expect((await savePaper(open)).body.fields).toEqual({ draft: 'running' });
    pass(pace.done);
    const after = await paperDraft(draft.id);
    const changed = itemsIn(after).filter(
      (item, index) => JSON.stringify(item) !== JSON.stringify(itemsIn(draft)[index]),
    );
    expect(changed.map(({ id }) => id)).toEqual([target.id]);
    expect(changed[0]).toMatchObject({
      origin: 'regenerated',
      kind: target.kind,
      marks: target.marks,
      difficulty: target.difficulty,
    });
    expect(changed[0]!.text).not.toBe(target.text);
    const keys = await answersOf(after);
    for (const answer of keys.answers) {
      const old = before.answers.find(({ itemId }) => itemId === answer.itemId);
      if (answer.itemId === target.id) expect(answer).not.toEqual(old);
      else expect(answer).toEqual(old);
    }
    expect(after.versions.map(({ reason }) => reason)).toEqual(['regenerated', 'generated']);
  });

  it('frees the draft when writing again is cancelled', async () => {
    const draft = await newPaper();
    const itemId = itemsIn(draft)[0]!.id;
    const job = await ok<AiJob>(step('paper', draft, 'regeneration', { itemId }), 201);
    await ok(post(`/ai/jobs/${job.id}/cancellation`, { attempt: 1 }, nasrin));
    const after = await paperDraft(draft.id);
    expect(after).toMatchObject({ runningJobId: null, version: draft.version });
    expect(after.sections).toEqual(draft.sections);
  });

  it('can be edited, put in order, shortened and brought back', async () => {
    const draft = await newPaper();
    const [mcq, short, creative] = draft.sections;
    const strip = ({
      origin: _o,
      hasAnswer: _h,
      questionId: _q,
      ...item
    }: (typeof draft.sections)[number]['items'][number]) => item;
    const first = strip(mcq!.items[0]!);
    const sections = [
      { ...short!, items: short!.items.map(strip).reverse() },
      {
        ...mcq!,
        items: [
          {
            ...first,
            text: 'A better question of the teacher?',
            options: [...first.options].reverse(),
          },
          ...mcq!.items.slice(2).map(strip),
          {
            id: 'own-1',
            kind: 'mcq' as const,
            chapterId: null,
            topic: 'Own work',
            difficulty: 'easy' as const,
            marks: 1,
            text: 'Written by the teacher?',
            options: ['Yes', 'No'],
          },
        ],
      },
      { ...creative!, items: creative!.items.map(strip) },
    ];
    const keyBefore = await answersOf(draft);
    const saved = await ok<AiPaperDraft>(savePaper(draft, { sections }));
    expect(saved.version).toBe(draft.version + 1);
    expect(saved.sections[0]!.items.map(({ id }) => id)).toEqual(
      short!.items.map(({ id }) => id).reverse(),
    );
    const [edited] = saved.sections[1]!.items;
    expect(edited).toMatchObject({ origin: 'edited', hasAnswer: true });
    // The right option moved with the others.
    const correct = (all: AiAnswerKey, id: string) =>
      all.answers.find(({ itemId }) => itemId === id)!.correct!;
    const then = first.options[correct(keyBefore, first.id)];
    expect(edited!.options[correct(await answersOf(saved), first.id)]).toBe(then);

    const own = saved.sections[1]!.items.at(-1)!;
    expect(own).toMatchObject({ origin: 'added', hasAnswer: false });
    expect(saved.problems).toContainEqual({
      code: 'answer_missing',
      severity: 'blocking',
      sectionId: 'part-1',
      itemId: 'own-1',
    });
    expect((await step('paper', saved, 'review')).body.fields).toEqual({ draft: 'answer_missing' });

    const answered = await ok<AiPaperDraft>(
      put(
        `/ai/paper-drafts/${draft.id}/answers`,
        {
          version: saved.version,
          submissionKey: key(),
          answers: [{ itemId: 'own-1', correct: 0, answer: '', guideline: '' }],
        },
        nasrin,
      ),
    );
    expect(answered.problems.filter(({ severity }) => severity === 'blocking')).toEqual([]);

    const back = await ok<AiPaperDraft>(step('paper', answered, 'restoration', { number: 1 }));
    expect(back.sections).toEqual(draft.sections);
    expect(back.versions[0]).toMatchObject({ reason: 'restored', number: 4 });
    expect(refusal(await step('paper', back, 'restoration', { number: 99 }))).toBe('409 conflict');
  });

  it('is not overwritten by an older window', async () => {
    const draft = await newPaper();
    await ok(savePaper(draft, { title: 'First window' }));
    expect(refusal(await savePaper(draft, { title: 'Second window' }))).toBe('409 stale_record');
    expect((await paperDraft(draft.id)).title).toBe('First window');
  });

  it('cannot be reviewed while marks, words or sections are wrong', async () => {
    const draft = await newPaper();
    const strip = draft.sections.map(({ items, ...section }) => ({
      ...section,
      items: items.map(({ origin: _o, hasAnswer: _h, questionId: _q, ...item }) => item),
    }));
    const codes = async (sections: object[], from: AiPaperDraft) => {
      const saved = await ok<AiPaperDraft>(savePaper(from, { sections }));
      expect(saved.may.review).toBe(false);
      return { saved, codes: [...new Set(saved.problems.map(({ code }) => code))] };
    };
    const without = await codes([strip[0]!, strip[1]!], draft);
    expect(without.codes).toEqual(['marks_differ']);
    const empty = await codes([...strip, { ...strip[0]!, id: 'more', items: [] }], without.saved);
    // The question that was taken out came back without its answer.
    expect(new Set(empty.codes)).toEqual(new Set(['empty_section', 'answer_missing']));
    const [one, two, ...others] = strip[0]!.items;
    const twice = await codes(
      [
        { ...strip[0]!, items: [one, { ...two!, text: `${one!.text}!!` }, ...others] },
        strip[1]!,
        strip[2]!,
      ],
      empty.saved,
    );
    expect(twice.codes).toContain('same_words');
    const options = await codes(
      [
        { ...strip[0]!, items: [{ ...one!, options: ['Same', 'same '] }, two, ...others] },
        strip[1]!,
        strip[2]!,
      ],
      twice.saved,
    );
    expect(options.codes).toContain('same_options');
  });

  it('keeps dangerous words as plain words', async () => {
    const draft = await newPaper();
    const text = '<img src=x onerror=alert(1)> {{constructor}} ${process.env}';
    const saved = await ok<AiPaperDraft>(savePaper(draft, { title: text, instructions: text }));
    expect(saved).toMatchObject({ title: text, instructions: text });
  });

  it('can be put away for good', async () => {
    const draft = await newPaper();
    const body = { version: draft.version, submissionKey: key() };
    const path = `/ai/drafts/${draft.id}/discard`;
    expect((await post(path, body, nasrin)).body.status).toBe('discarded');
    expect((await post(path, body, nasrin)).body.status).toBe('discarded');
    expect(await draftsOf(nasrin)).toEqual([]);
    expect(await draftsOf(nasrin, '&status=discarded')).toHaveLength(1);
    expect((await get(`/ai/paper-drafts/${draft.id}`, nasrin)).status).toBe(404);
  });
});

describe('Saving a paper draft', () => {
  it('marks only the question that was changed, and makes no version when nothing was', async () => {
    const draft = await newPaper();
    const unchanged = await ok<AiPaperDraft>(savePaper(draft));
    expect(unchanged.versions).toHaveLength(1);
    expect(itemsIn(unchanged).every(({ origin }) => origin === 'generated')).toBe(true);

    const [first, ...rest] = itemsIn(unchanged);
    const sections = unchanged.sections.map(({ id, title, instructions, items }) => ({
      id,
      title,
      instructions,
      items: items.map(({ origin: _o, hasAnswer: _h, questionId: _q, ...item }) =>
        item.id === first!.id ? { ...item, text: 'Which of these is prime?' } : item,
      ),
    }));
    const changed = await ok<AiPaperDraft>(savePaper(unchanged, { sections }));
    expect(itemsIn(changed).map(({ origin }) => origin)).toEqual([
      'edited',
      ...rest.map(() => 'generated'),
    ]);
    expect(changed.versions).toHaveLength(2);
  });
});

describe('Handing questions to the bank', () => {
  it('needs a review first, and the review ends with the next change', async () => {
    const draft = await newPaper();
    const itemIds = [itemsIn(draft)[0]!.id];
    expect((await step('paper', draft, 'questions', { itemIds })).body.fields).toEqual({
      draft: 'not_reviewed',
    });
    const checked = await reviewed(draft);
    expect(checked).toMatchObject({ status: 'reviewed', may: { saveQuestions: true } });
    const edited = await ok<AiPaperDraft>(savePaper(checked, { title: 'Changed again' }));
    expect(edited).toMatchObject({ status: 'draft', reviewedAt: null });
    expect(refusal(await step('paper', edited, 'questions', { itemIds }))).toBe('409 conflict');
  });

  it('adds drafts of the same teacher, once each', async () => {
    const before = data().questions.length;
    const draft = await reviewed(await newPaper());
    const itemIds = itemsIn(draft)
      .slice(0, 3)
      .map(({ id }) => id);
    const body = { version: draft.version, submissionKey: key(), itemIds };
    const path = `/ai/paper-drafts/${draft.id}/questions`;
    const [one, two] = await Promise.all([post(path, body, nasrin), post(path, body, nasrin)]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(data().questions).toHaveLength(before + 3);
    const again = await ok<AiPaperDraft>(
      step('paper', one.body, 'questions', { itemIds: itemsIn(draft).map(({ id }) => id) }),
    );
    expect(data().questions).toHaveLength(before + 16);
    expect(again.may.saveQuestions).toBe(false);

    const id = itemsIn(again)[0]!.questionId!;
    const question = await ok<Question>(
      get('/examinations/questions?pageSize=100&classId=c9&subjectId=mathematics', nasrin).then(
        ({ status, body: page }) => ({
          status,
          body: page.items.find((row: Question) => row.id === id),
        }),
      ),
    );
    expect(question).toMatchObject({ status: 'draft', mayEdit: true });
  });

  it('finds the same question of an earlier draft instead of adding it again', async () => {
    const first = await reviewed(await newPaper());
    const itemIds = itemsIn(first).map(({ id }) => id);
    await ok(step('paper', first, 'questions', { itemIds }));
    const before = data().questions.length;
    const second = await newPaper();
    expect(second.problems.every(({ code }) => code === 'in_bank')).toBe(true);
    await ok(step('paper', await reviewed(second), 'questions', { itemIds }));
    expect(data().questions).toHaveLength(before);
  });
});

describe('Handing a paper to the examination', () => {
  const handOver = (draft: AiPaperDraft, more: object = {}) =>
    step('paper', draft, 'question-paper', {
      examId: annual,
      examSubjectId: mathsOfAnnual,
      ...more,
    });

  it('creates one draft paper and leaves every approval to the people', async () => {
    const [papers, questions] = [data().papers.length, data().questions.length];
    const draft = await reviewed(await newPaper());
    const body = {
      version: draft.version,
      submissionKey: key(),
      examId: annual,
      examSubjectId: mathsOfAnnual,
    };
    const path = `/ai/paper-drafts/${draft.id}/question-paper`;
    const answers = await Promise.all([post(path, body, nasrin), post(path, body, nasrin)]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    const done = answers[0]!.body as AiPaperDraft;
    expect(done).toMatchObject({ status: 'handed_over', may: { edit: false, discard: false } });
    expect(data().papers).toHaveLength(papers + 1);
    expect(data().questions).toHaveLength(questions + 16);

    const paper = await ok<Paper>(get(`/examinations/question-papers/${done.paperId}`, nasrin));
    expect(paper.summary.status).toBe('draft');
    expect(paper.summary.marks).toBe(30);
    // The questions are drafts too. The paper cannot be handed in before they are checked there.
    const submit = await post(
      `/examinations/question-papers/${paper.summary.id}/submission`,
      { version: paper.summary.version, submissionKey: key() },
      nasrin,
    );
    expect(submit.status).toBe(409);
    expect(submit.body.fields).toEqual({ paper: 'question_not_active' });
    expect(data().papers.at(-1)).toMatchObject({ status: 'draft', submittedById: null });

    const again = await step('paper', done, 'question-paper', {
      examId: annual,
      examSubjectId: mathsOfAnnual,
    });
    expect(again.body.fields).toEqual({ draft: 'is_handed_over' });
    expect(data().papers).toHaveLength(papers + 1);
  });

  it('is refused before the review and for another class', async () => {
    const draft = await newPaper();
    expect((await handOver(draft)).body.fields).toEqual({ draft: 'not_reviewed' });
    const checked = await reviewed(draft);
    expect(
      (await handOver(checked, { examSubjectId: 'sub_annual_c10_mathematics' })).body.fields,
    ).toEqual({ examSubjectId: 'other_subject' });
    expect((await handOver(checked, { examId: 'exm_none' })).body.fields).toEqual({
      examId: 'unknown',
    });
  });

  it('adds nothing at all when any part of it is refused', async () => {
    const draft = await reviewed(await newPaper());
    const before = { papers: data().papers.length, questions: data().questions.length };
    // October is over and its year is open, but a cancelled examination takes no paper.
    const { change } = await import('./phase-03');
    change((all) => {
      all.exams.find((row) => row.id === annual)!.cancelled = true;
    });
    const answer = await handOver(draft);
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(data().papers).toHaveLength(before.papers);
    expect(data().questions).toHaveLength(before.questions);
    expect(await paperDraft(draft.id)).toMatchObject({ status: 'reviewed', paperId: null });
  });

  it('keeps the draft private while the paper is under way', async () => {
    const job = await finished('paper-jobs', paperConfig(), nasrin);
    for (const caller of [rafiq, sadia]) {
      expect([403, 404]).toContain(
        (await get(`/ai/paper-drafts/${job.draftIds[0]}`, caller)).status,
      );
    }
  });
});
