// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { PaperInput, Question, QuestionInput } from '@/api/types';
import type { Caller } from './mock-api';
import { setUpMockApi } from './mock-api';
import { change, data, get, golam, post, put, refused } from './phase-03';
import { sadia } from './phase-04';
import { annual, key, newExam, october, ok, rafiqul } from './phase-06';

setUpMockApi();

const questions = '/examinations/questions';
const papers = '/examinations/question-papers';

/** Golam teaches physics in class 9 and Sadia teaches English there. Neither teaches the other. */
const physicsQuestion = (more: Partial<QuestionInput> = {}): QuestionInput => ({
  submissionKey: key(),
  subjectId: 'physics',
  classId: 'c9',
  chapterId: null,
  topic: 'Force',
  kind: 'short',
  marks: 5,
  difficulty: 'easy',
  text: 'Physics words of the first revision',
  options: [],
  answer: 'Physics answer of the first revision',
  guideline: '',
  ...more,
});
const englishWords = {
  subjectId: 'english',
  topic: 'Tenses',
  text: 'English words of the second revision',
  answer: 'English answer of the second revision',
};

/** The controller reaches every subject, so only they can move a question out of one. */
const move = async (id: string, more: Partial<QuestionInput> = englishWords): Promise<Question> => {
  const { version } = data().questions.find((row) => row.id === id)!;
  return ok(put(`${questions}/${id}`, { ...physicsQuestion(more), version }, rafiqul));
};
const seenBy = async (caller: Caller): Promise<Question[]> =>
  (await ok(get(`${questions}?pageSize=100`, caller))).items;

/** Golam keeps the permission and loses the subject: from now on he teaches something else. */
const teachesOtherSubject = () =>
  change((all) => {
    for (const row of all.assignments) {
      if (row.memberId === 'mbr_rajarbag_golam' && row.scope.kind === 'subject') {
        row.scope.subjectId = 'chemistry';
      }
    }
  });

describe('sending the creation of a question again', () => {
  it('gives the same question once more while it can be seen', async () => {
    const body = physicsQuestion();
    const first = await ok(post(questions, body, golam), 201);
    const before = data().questions.length;
    expect(await ok(post(questions, body, golam), 201)).toEqual(first);
    expect(data().questions).toHaveLength(before);
  });

  it('does not show a question that was moved to a subject of others', async () => {
    const body = physicsQuestion();
    const { id } = await ok(post(questions, body, golam), 201);
    await move(id);
    const again = await refused(() => post(questions, body, golam), 404);
    expect(JSON.stringify(again.body)).not.toMatch(/words|answer of/);
    // The controller, who may see it, is not kept from anything.
    expect((await seenBy(rafiqul)).find((row) => row.id === id)?.content.text).toBe(
      englishWords.text,
    );
  });

  it('does not show a question to somebody who no longer teaches the subject', async () => {
    const body = physicsQuestion();
    await ok(post(questions, body, golam), 201);
    teachesOtherSubject();
    await refused(() => post(questions, body, golam), 404);
    // Not a way to a second question either.
    await refused(() => post(questions, { ...body, submissionKey: key() }, golam), 403);
  });

  it('is refused for another person with the same key', async () => {
    const body = physicsQuestion();
    await ok(post(questions, body, golam), 201);
    const other = await refused(() => post(questions, body, sadia), 409);
    expect(JSON.stringify(other.body)).not.toMatch(/words|answer of/);
  });
});

describe('a question that was moved to another subject', () => {
  it('leaves the words of the old subject behind for the teachers of the new one', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    await move(id);
    const seen = (await seenBy(sadia)).find((row) => row.id === id)!;
    expect(seen.content.text).toBe(englishWords.text);
    expect(seen.revisions.map((row) => row.revision)).toEqual([2]);
    expect(JSON.stringify(seen)).not.toMatch(/Physics (words|answer)/);
    // The other way round, the old teachers do not see the question at all.
    expect((await seenBy(golam)).some((row) => row.id === id)).toBe(false);
  });

  it('keeps the whole history for whoever reaches both subjects', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    const moved = await move(id);
    expect(moved.revisions.map((row) => row.revision)).toEqual([2, 1]);
    const seen = (await seenBy(rafiqul)).find((row) => row.id === id)!;
    expect(seen.revisions.map((row) => row.text)).toEqual([
      englishWords.text,
      'Physics words of the first revision',
    ]);
  });

  it('hides what was written elsewhere after it came back', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    await move(id);
    await move(id, { text: 'Physics words of the third revision' });
    const seen = (await seenBy(golam)).find((row) => row.id === id)!;
    expect(seen.revisions.map((row) => row.revision)).toEqual([3, 1]);
    expect(JSON.stringify(seen)).not.toMatch(/English (words|answer)/);
  });

  it('hides the words of another class in the same way', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    await move(id, { classId: 'c10', text: 'Class 10 words' });
    const delwar = { account: 'usr_delwar' };
    const seen = (await seenBy(delwar)).find((row) => row.id === id)!;
    expect(seen.revisions.map((row) => row.text)).toEqual(['Class 10 words']);
  });

  it('does not show its new words or answers in an open paper of the old subject', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    const exam = data().exams.find((row) => row.id === annual)!;
    const subject = exam.config.subjects.find(
      (row) => row.subjectId === 'physics' && row.classId === 'c9',
    )!;
    const body: PaperInput = {
      submissionKey: key(),
      examId: annual,
      examSubjectId: subject.id,
      title: 'A paper in progress',
      minutes: 60,
      instructions: '',
      sections: [
        { id: 's', title: 'All', instructions: '', items: [{ questionId: id, marks: 5 }] },
      ],
    };
    const paper = await ok(post(papers, body, golam), 201);
    expect(paper.questions).toHaveLength(1);
    const at = `${papers}/${paper.summary.id}`;
    const everything = async (caller: Caller) =>
      JSON.stringify([
        await ok(get(at, caller)),
        await ok(post(`${at}/access`, { kind: 'print' }, caller)),
        await ok(post(`${at}/access`, { kind: 'answer_key' }, caller)),
      ]);
    expect(await everything(golam)).toContain('Physics answer');

    await move(id);
    expect(await everything(golam)).not.toMatch(/English (words|answer)/);
    const again = await ok(post(papers, body, golam), 201);
    expect(JSON.stringify(again)).not.toMatch(/English (words|answer)/);
    // The author still learns what is wrong with the paper, and a reviewer sees all of it.
    expect(again.problems.map((row: { code: string }) => row.code)).toContain('wrong_subject');
    expect(await everything(rafiqul)).toMatch(/English answer/);
  });
});

describe('a paper whose author no longer teaches the subject', () => {
  it('cannot be handed in to read newer words of its questions', async () => {
    const { id } = await ok(post(questions, physicsQuestion(), golam), 201);
    const status = { version: 1, submissionKey: key(), status: 'active' };
    await ok(post(`${questions}/${id}/status`, status, golam));
    const exam = data().exams.find((row) => row.id === annual)!;
    const subject = exam.config.subjects.find((row) => row.subjectId === 'physics')!;
    const body = {
      submissionKey: key(),
      examId: annual,
      examSubjectId: subject.id,
      title: 'A paper in progress',
      minutes: 60,
      instructions: '',
      sections: [
        { id: 's', title: 'All', instructions: '', items: [{ questionId: id, marks: 5 }] },
      ],
    };
    const paper = await ok(post(papers, body, golam), 201);
    expect(paper.may.submit).toBe(true);
    teachesOtherSubject();
    await move(id, { text: 'Later physics words', answer: 'Later physics answer' });

    const at = `${papers}/${paper.summary.id}`;
    const open = await ok(get(at, golam));
    expect(open.may.submit).toBe(false);
    expect(JSON.stringify(open)).not.toContain('Later physics');
    await refused(() => post(`${at}/submission`, { version: 1, submissionKey: key() }, golam), 403);
    const answers = await ok(post(`${at}/access`, { kind: 'answer_key' }, golam));
    expect(JSON.stringify(answers)).not.toContain('Later physics');
  });
});

describe('sending any other creation again', () => {
  it('shows a paper only as long as the person may see it', async () => {
    const [seed] = data().papers.filter((row) => row.authorId === 'usr_golam');
    const { examId, examSubjectId, title, minutes, instructions, sections } = seed!.content;
    const body: PaperInput = {
      submissionKey: key(),
      examId,
      examSubjectId,
      title,
      minutes,
      instructions,
      sections,
    };
    const { summary } = await ok(post(papers, body, golam), 201);
    expect((await ok(post(papers, body, golam), 201)).summary.id).toBe(summary.id);
    change((all) => {
      all.papers.find((row) => row.id === summary.id)!.authorId = 'usr_sadia';
    });
    await refused(() => get(`${papers}/${summary.id}`, golam), 404);
    await refused(() => post(papers, body, golam), 404);
  });

  it('shows a result correction only as long as the person may see it', async () => {
    const version = data()
      .exams.find((row) => row.id === october)!
      .results.at(-1)!;
    const student = version.students.find((row) => row.section.id === 'c9-a')!;
    const own = student.subjects.find((row) => row.examSubjectId === 'sub_oct_c9_english')!;
    const path = `/examinations/exams/${october}/results/corrections`;
    const body = {
      submissionKey: key(),
      resultVersion: version.version,
      studentId: student.student.id,
      examSubjectId: own.examSubjectId,
      componentId: 'oct_c9_english_written',
      state: 'present',
      marks: own.components[0]!.marks === 30 ? 29 : 30,
      reason: 'One page was overlooked',
    };
    const first = await ok(post(path, body, sadia), 201);
    expect((await ok(post(path, body, sadia), 201)).id).toBe(first.id);
    change((all) => {
      all.resultCorrections.find((row) => row.id === first.id)!.requestedById = 'usr_golam';
    });
    await refused(() => post(path, body, sadia), 404);
  });

  it('gives an examination again to those who manage examinations', async () => {
    const body = newExam();
    const first = await ok(post('/examinations/exams', body, rafiqul), 201);
    const again = await ok(post('/examinations/exams', body, rafiqul), 201);
    expect(again.summary.id).toBe(first.summary.id);
  });

  it('never makes a second record in place of one that is gone', async () => {
    const body = physicsQuestion();
    const { id } = await ok(post(questions, body, golam), 201);
    change((all) => {
      all.questions = all.questions.filter((row) => row.id !== id);
    });
    await refused(() => post(questions, body, golam), 404);
  });
});
