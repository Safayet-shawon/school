import type {
  Paper,
  PaperPrint,
  PaperProblem,
  PaperSummary,
  Question,
  QuestionContent,
  Session,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { exact, rounded, sum } from '@/platform/examinations/exact';
import type { PaperRow, QuestionRow } from './exam-types';
import { examBy, historyOf, subjectOf } from './examinations';
import { yearClosed } from './links';
import { actorName, plain } from './names';
import { reachesCourse, subjectRef } from './schedule';
import { classRef } from './students';
import type { Dataset } from './types';

/* -------------------------------------------------------------- Questions */

/** The bank of a subject is for whoever teaches it in that class, and for the controller. */
export const reachesQuestions = (
  data: Dataset,
  session: Session,
  { classId, subjectId }: Pick<QuestionContent, 'classId' | 'subjectId'>,
  permission: 'questions.manage' | 'papers.manage' = 'questions.manage',
) =>
  canEverywhere(session, permission) ||
  data.sections.some(
    (section) =>
      section.classId === classId && reachesCourse(session, permission, section, subjectId),
  );

export const contentOf = (row: QuestionRow) => row.revisions[0]!.content;
export const seesQuestion = (data: Dataset, session: Session, row: QuestionRow) =>
  reachesQuestions(data, session, contentOf(row));
export const editsQuestion = (data: Dataset, session: Session, row: QuestionRow) =>
  seesQuestion(data, session, row) &&
  (row.authorId === session.user.id || canEverywhere(session, 'questions.manage'));

/** Letters and numbers only, so that another comma does not make another question. */
export const wordsOnly = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

export const similarTo = (data: Dataset, content: QuestionContent, exceptId?: string) =>
  data.questions.filter(
    (row) =>
      row.id !== exceptId &&
      row.status !== 'retired' &&
      contentOf(row).subjectId === content.subjectId &&
      contentOf(row).classId === content.classId &&
      wordsOnly(contentOf(row).text) === wordsOnly(content.text),
  );

const idsIn = (row: Pick<PaperRow, 'content'>) =>
  row.content.sections.flatMap((section) => section.items.map((item) => item.questionId));

const chapterName = (data: Dataset, id: string) =>
  data.curriculums.flatMap((row) => row.chapters).find((row) => row.id === id)?.title;

export function questionView(data: Dataset, session: Session, row: QuestionRow): Question {
  const content = contentOf(row);
  const newest = row.revisions[0]!;
  return {
    id: row.id,
    version: row.version,
    revision: newest.revision,
    status: row.status,
    subject: subjectRef(data, content.subjectId),
    class: classRef(data, content.classId),
    chapter: content.chapterId
      ? { id: content.chapterId, name: chapterName(data, content.chapterId) ?? plain('—') }
      : null,
    author: actorName(data, row.authorId),
    updatedAt: newest.at,
    usedIn: canEverywhere(session, 'papers.review')
      ? data.papers.filter((paper) => idsIn(paper).includes(row.id)).length
      : null,
    similar: similarTo(data, content, row.id).length,
    content,
    // A question can move to another subject or class. What it said there stays with those who
    // reach that place.
    revisions: row.revisions
      .filter((item) => reachesQuestions(data, session, item.content))
      .map(({ byId, content: { text, marks }, ...rest }) => ({
        ...rest,
        by: actorName(data, byId),
        text,
        marks,
      })),
    mayEdit: editsQuestion(data, session, row),
  };
}

/* ----------------------------------------------------------------- Papers */

const reviews = (session: Session) => canEverywhere(session, 'papers.review');
const wrote = (session: Session, row: PaperRow) =>
  row.authorId === session.user.id && can(session, 'papers.manage');

/** The author and the reviewers. A colleague of the same subject is not one of them. */
export const seesPaper = (session: Session, row: PaperRow) =>
  reviews(session) || wrote(session, row);

/** Under review and later the pinned revisions count. In a draft it is the newest one. */
export function questionIn(data: Dataset, row: PaperRow, questionId: string) {
  const question = data.questions.find((item) => item.id === questionId);
  const pinned = row.pinned.find((item) => item.questionId === questionId);
  const revision =
    question?.revisions.find((item) => item.revision === pinned?.revision) ??
    question?.revisions[0];
  return question && revision ? { question, ...revision } : undefined;
}

/**
 * The words of a question in a paper, for this person. A paper that was handed in has its own
 * fixed revisions. In a draft the newest one counts, and that may have moved to a subject the
 * author does not reach. Then it is left out, and the paper only says that something is wrong.
 */
function shownIn(data: Dataset, session: Session, row: PaperRow, questionId: string) {
  const used = questionIn(data, row, questionId);
  const fixed = row.pinned.some((item) => item.questionId === questionId);
  return used && (fixed || reviews(session) || reachesQuestions(data, session, used.content))
    ? used
    : undefined;
}

export function paperProblems(data: Dataset, row: PaperRow): PaperProblem[] {
  const found: PaperProblem[] = [];
  const add = (
    code: PaperProblem['code'],
    severity: PaperProblem['severity'],
    sectionId: string | null = null,
    questionId: string | null = null,
  ) => found.push({ code, severity, sectionId, questionId });
  const exam = examBy(data, row.content.examId);
  const subject = exam && subjectOf(exam, row.content.examSubjectId);
  const seen = new Set<string>();
  const texts = new Set<string>();
  for (const section of row.content.sections) {
    if (section.items.length === 0) add('empty_section', 'blocking', section.id);
    for (const { questionId } of section.items) {
      const used = questionIn(data, row, questionId);
      if (!used || used.question.status !== 'active') {
        add('question_not_active', 'blocking', section.id, questionId);
      }
      if (!used) continue;
      const { subjectId, classId } = used.content;
      if (subjectId !== subject?.subjectId || classId !== subject.classId) {
        add('wrong_subject', 'blocking', section.id, questionId);
      }
      const text = wordsOnly(used.content.text);
      if (seen.has(questionId)) add('question_twice', 'blocking', section.id, questionId);
      else if (texts.has(text)) add('same_words', 'warning', section.id, questionId);
      seen.add(questionId);
      texts.add(text);
    }
  }
  const { marks, expectedMarks } = totalsOf(data, row);
  if (marks !== expectedMarks) add('marks_differ', 'warning');
  return found;
}

function totalsOf(data: Dataset, row: PaperRow) {
  const total = (values: number[]) => rounded(sum(values.map(exact)), 2, 'down');
  const exam = examBy(data, row.content.examId);
  const subject = exam && subjectOf(exam, row.content.examSubjectId);
  return {
    marks: total(row.content.sections.flatMap((item) => item.items.map(({ marks }) => marks))),
    expectedMarks: total(
      (subject?.components ?? [])
        .filter((item) => item.kind === 'theory' || item.kind === 'mcq')
        .map((item) => item.maxMarks),
    ),
  };
}

export function paperSummary(data: Dataset, row: PaperRow): PaperSummary {
  const exam = examBy(data, row.content.examId)!;
  const subject = subjectOf(exam, row.content.examSubjectId)!;
  return {
    id: row.id,
    reference: row.reference,
    version: row.version,
    revision: row.revision,
    status: row.status,
    title: row.content.title,
    exam: { id: exam.id, name: exam.config.name },
    subject: subjectRef(data, subject.subjectId),
    class: classRef(data, subject.classId),
    ...totalsOf(data, row),
    questions: idsIn(row).length,
    author: actorName(data, row.authorId),
    updatedAt: row.updatedAt,
    returned: row.returned,
  };
}

export function paperView(data: Dataset, session: Session, row: PaperRow): Paper {
  const exam = examBy(data, row.content.examId)!;
  const open = !exam.cancelled && !yearClosed(data, exam.config.yearId);
  const problems = paperProblems(data, row);
  const sound = problems.every((item) => item.severity === 'warning');
  return {
    summary: paperSummary(data, row),
    content: row.content,
    questions: [...new Set(idsIn(row))].flatMap((id) => {
      const used = shownIn(data, session, row, id);
      if (!used) return [];
      const { kind, text, topic, options } = used.content;
      return {
        id,
        revision: used.revision,
        kind,
        text,
        topic,
        options: options.map((item) => item.text),
      };
    }),
    problems,
    revisions: row.earlier.map(({ revision, status, at, byId }) => ({
      revision,
      status,
      at,
      by: actorName(data, byId),
    })),
    access: reviews(session) ? historyOf(data, row.access) : [],
    history: historyOf(data, row.events),
    may: {
      edit: open && row.status === 'draft' && wrote(session, row),
      // Handing in fixes the newest words for good, so the author has to be able to read them.
      submit:
        open &&
        row.status === 'draft' &&
        wrote(session, row) &&
        sound &&
        idsIn(row).every((id) => shownIn(data, session, row, id)),
      review:
        open && row.status === 'in_review' && reviews(session) && row.authorId !== session.user.id,
      lock: open && row.status === 'approved' && reviews(session),
      revise:
        open &&
        ['approved', 'locked'].includes(row.status) &&
        (wrote(session, row) || reviews(session)),
      print: true,
      answers: true,
    },
  };
}

/** The words of a paper. The answers come along only when they were asked for by name. */
export function printOfPaper(
  data: Dataset,
  session: Session,
  row: PaperRow,
  copy: string,
  withAnswers: boolean,
): PaperPrint {
  const summary = paperSummary(data, row);
  let number = 0;
  return {
    title: summary.title,
    exam: summary.exam.name,
    subject: summary.subject.name,
    class: summary.class.name,
    minutes: row.content.minutes,
    marks: summary.marks,
    instructions: row.content.instructions,
    revision: row.revision,
    status: row.status,
    copy,
    sections: row.content.sections.map(({ title, instructions, items }) => ({
      title,
      instructions,
      items: items.flatMap(({ questionId, marks }) => {
        const used = shownIn(data, session, row, questionId);
        if (!used) return [];
        const { text, options, answer, guideline } = used.content;
        const right = options.filter((item) => item.correct).map((item) => item.text);
        return {
          number: (number += 1),
          marks,
          text,
          options: options.map((item) => item.text),
          answer: withAnswers ? [...right, answer].filter(Boolean).join(' · ') : null,
          guideline: withAnswers ? guideline : null,
        };
      }),
    })),
  };
}
