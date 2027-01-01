import { http, HttpResponse } from 'msw';
import type {
  ExamCommand,
  ExamDecision,
  ExamReasonCommand,
  PaperAccessInput,
  PaperInput,
  Question,
  QuestionContent,
  QuestionInput,
  QuestionStatusInput,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { clock } from '../clock';
import { audit } from '../data/audit';
import {
  contentOf,
  editsQuestion,
  paperProblems,
  paperSummary,
  paperView,
  printOfPaper,
  questionView,
  reachesQuestions,
  seesPaper,
  seesQuestion,
} from '../data/exam-papers';
import type { PaperContentRow, PaperRow, QuestionRow } from '../data/exam-types';
import { addExamEvent, examBy, seesExam, subjectOf, tellAbout } from '../data/examinations';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import { subjectRef } from '../data/schedule';
import { classRef } from '../data/students';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, open, outOfScope, paginate, queryOf, url } from '../http';
import type { Fields } from '../rules/academics';
import { examShapes as shapes } from '../rules/exam-shapes';
import { command, creation } from './exam-commands';

const scoped = { everywhere: false };
const statuses = ['draft', 'active', 'retired'];
const kinds = ['mcq', 'short', 'descriptive', 'creative', 'practical'];
const twoDecimals = (value: number) => Number(value.toFixed(2)) === value;

/* -------------------------------------------------------------- Questions */

const contentFrom = (body: QuestionInput): QuestionContent => ({
  subjectId: body.subjectId,
  classId: body.classId,
  chapterId: body.chapterId,
  topic: body.topic.trim(),
  kind: body.kind,
  marks: body.marks,
  difficulty: body.difficulty,
  text: body.text.trim(),
  options: body.options.map(({ text, correct }) => ({ text: text.trim(), correct })),
  answer: body.answer.trim(),
  guideline: body.guideline.trim(),
});

function questionProblems(data: Dataset, content: QuestionContent) {
  const fields: Fields = {};
  const taught = data.mappings.some(
    (row) => row.classId === content.classId && row.subjectId === content.subjectId,
  );
  if (!taught) fields.subjectId = 'not_taught';
  const chapter = data.curriculums.some(
    (row) =>
      row.classId === content.classId &&
      row.subjectId === content.subjectId &&
      row.chapters.some((item) => item.id === content.chapterId),
  );
  if (content.chapterId && !chapter) fields.chapterId = 'unknown';
  if (!twoDecimals(content.marks)) fields.marks = 'precision';
  if (content.kind === 'mcq') {
    if (content.options.length < 2) fields.options = 'too_few';
    else if (content.options.filter((item) => item.correct).length !== 1) {
      fields.options = 'one_correct';
    }
  } else {
    if (content.options.length > 0) fields.options = 'only_mcq';
    if (!content.answer && !content.guideline) fields.answer = 'required';
  }
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

/** Never the words of the question. The history is read by more people than the bank. */
const questionAudit = (
  data: Dataset,
  session: Session,
  row: QuestionRow,
  action: Parameters<typeof audit>[2]['action'],
) => {
  const { subjectId, classId } = contentOf(row);
  const [subject, group] = [subjectRef(data, subjectId).name, classRef(data, classId).name];
  audit(data, session, {
    action,
    resource: 'exam_question',
    resourceId: row.id,
    resourceName: { en: `${subject.en}, ${group.en}`, bn: `${subject.bn}, ${group.bn}` },
  });
};

/** Adds a question by the rules of the bank. Whoever calls it has opened the request already. */
export function addQuestion(data: Dataset, session: Session, body: QuestionInput) {
  const content = contentFrom(body);
  const wrong = questionProblems(data, content);
  if (wrong) return wrong;
  if (!reachesQuestions(data, session, content)) return outOfScope();
  const row: QuestionRow = {
    id: nextId(data, 'qst'),
    version: 1,
    status: 'draft',
    authorId: session.user.id,
    revisions: [{ revision: 1, at: clock.now, byId: session.user.id, content }],
  };
  data.questions.push(row);
  questionAudit(data, session, row, 'created');
  return row;
}

const questionWork = {
  permission: 'questions.manage' as const,
  find: (data: Dataset, session: Session, { questionId }: Record<string, string>) =>
    data.questions.find((row) => row.id === questionId && seesQuestion(data, session, row)),
  versionOf: (row: QuestionRow) => row.version,
  view: ({ data, session, row }: { data: Dataset; session: Session; row: QuestionRow }) =>
    questionView(data, session, row),
};
const editing = (work: { data: Dataset; session: Session; row: QuestionRow }) =>
  editsQuestion(work.data, work.session, work.row) ? null : { scope: true as const };

/* ----------------------------------------------------------------- Papers */

const paperFrom = (body: PaperInput): PaperContentRow => ({
  examId: body.examId,
  examSubjectId: body.examSubjectId,
  title: body.title.trim(),
  minutes: body.minutes,
  instructions: body.instructions.trim(),
  sections: body.sections,
});

function paperRefusal(data: Dataset, session: Session, content: PaperContentRow) {
  const exam = examBy(data, content.examId);
  if (!exam || !seesExam(data, session, exam)) return fieldsProblem({ examId: 'unknown' });
  const subject = subjectOf(exam, content.examSubjectId);
  if (!subject) return fieldsProblem({ examSubjectId: 'unknown' });
  if (exam.cancelled || yearClosed(data, exam.config.yearId)) {
    return fieldsProblem({ examId: 'closed' });
  }
  if (!reachesQuestions(data, session, subject, 'papers.manage')) return outOfScope();
  const fields: Fields = {};
  const ids = content.sections.map((item) => item.id);
  if (new Set(ids).size < ids.length) fields.sections = 'twice';
  content.sections.forEach((section, index) =>
    section.items.forEach(({ questionId, marks }, position) => {
      const at = `sections.${index}.items.${position}`;
      const question = data.questions.find((row) => row.id === questionId);
      if (!question || !seesQuestion(data, session, question)) {
        fields[`${at}.questionId`] = 'unknown';
      }
      if (!twoDecimals(marks)) fields[`${at}.marks`] = 'precision';
    }),
  );
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

/** The reference only. A title can already say too much about a paper. */
const paperAudit = (
  data: Dataset,
  session: Session,
  row: PaperRow,
  action: Parameters<typeof audit>[2]['action'],
  reason = '',
) =>
  audit(data, session, {
    action,
    resource: 'question_paper',
    resourceId: row.id,
    resourceName: plain(row.reference),
    reason,
  });

/** Adds a paper as a draft, by the rules of the papers. Review and approval come afterwards. */
export function addPaper(data: Dataset, session: Session, body: PaperInput) {
  const content = paperFrom(body);
  const wrong = paperRefusal(data, session, content);
  if (wrong) return wrong;
  const row: PaperRow = {
    id: nextId(data, 'qpr'),
    version: 1,
    reference: `QP-${clock.now.slice(2, 4)}-${String(data.papers.length + 1).padStart(3, '0')}`,
    revision: 1,
    status: 'draft',
    authorId: session.user.id,
    updatedAt: clock.now,
    content,
    pinned: [],
    returned: null,
    submittedById: null,
    earlier: [],
    access: [],
    events: [],
  };
  data.papers.push(row);
  addExamEvent(data, session, row.events, 'created');
  paperAudit(data, session, row, 'created');
  return row;
}

const step = (
  data: Dataset,
  session: Session,
  row: PaperRow,
  kind: string,
  action: Parameters<typeof audit>[2]['action'],
  reason = '',
) => {
  row.version += 1;
  row.updatedAt = clock.now;
  addExamEvent(data, session, row.events, kind, reason);
  paperAudit(data, session, row, action, reason);
};

const tellAuthor = (data: Dataset, row: PaperRow, en: string, bn: string) =>
  tellAbout(
    data,
    { en: `${en}: ${row.reference}`, bn: `${bn}: ${row.reference}` },
    { userId: row.authorId },
    'exam_papers',
  );

const paperWork = {
  permission: 'papers.manage' as const,
  find: (data: Dataset, session: Session, { paperId }: Record<string, string>) =>
    data.papers.find((row) => row.id === paperId && seesPaper(session, row)),
  versionOf: (row: PaperRow) => row.version,
  view: ({ data, session, row }: { data: Dataset; session: Session; row: PaperRow }) =>
    paperView(data, session, row),
};

type PaperStep = Pick<
  ReturnType<typeof paperView>['may'],
  'edit' | 'submit' | 'review' | 'lock' | 'revise'
>;

/** Says why a step is not possible. The page asks the same question to show its buttons. */
function paperStep(
  { data, session, row }: { data: Dataset; session: Session; row: PaperRow },
  name: keyof PaperStep,
) {
  if (paperView(data, session, row).may[name]) return null;
  const exam = examBy(data, row.content.examId)!;
  if (exam.cancelled || yearClosed(data, exam.config.yearId)) {
    return { locked: true, fields: { paper: 'exam_closed' } };
  }
  const reviews = canEverywhere(session, 'papers.review');
  const own = row.authorId === session.user.id;
  const expected = { edit: 'draft', submit: 'draft', review: 'in_review', lock: 'approved' };
  if (
    name === 'revise' ? !['approved', 'locked'].includes(row.status) : row.status !== expected[name]
  ) {
    return { locked: row.status === 'locked', fields: { paper: `is_${row.status}` } };
  }
  if (name === 'submit' && own) {
    const problem = paperProblems(data, row).find((item) => item.severity === 'blocking');
    if (problem) return { fields: { paper: problem.code } };
  }
  if (name === 'review' && reviews && own) return { fields: { paper: 'own_paper' } };
  return { scope: true as const };
}

export const examPaperHandlers = [
  http.get(url('/examinations/questions'), async (info) => {
    const context = await open(info, 'questions.manage', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      { status: statuses, kind: kinds, difficulty: ['easy', 'medium', 'hard'] },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const rows = context.empty
      ? []
      : data.questions.filter((row) => {
          const content = contentOf(row);
          const wanted = (['subjectId', 'classId', 'kind', 'difficulty'] as const).every(
            (key) => !params.get(key) || params.get(key) === content[key],
          );
          return (
            wanted &&
            seesQuestion(data, session, row) &&
            (!params.get('status') || params.get('status') === row.status) &&
            `${content.text} ${content.topic}`.toLowerCase().includes(search)
          );
        });
    const items: Question[] = [...rows]
      .sort(
        (a, b) => b.revisions[0]!.at.localeCompare(a.revisions[0]!.at) || a.id.localeCompare(b.id),
      )
      .map((row) => questionView(data, session, row));
    return HttpResponse.json(paginate(items, info.request));
  }),

  creation<QuestionInput, QuestionRow>({
    path: '/examinations/questions',
    permission: 'questions.manage',
    shape: shapes.question,
    find: (data, session, questionId) => questionWork.find(data, session, { questionId }),
    create: ({ data, session, body }) => addQuestion(data, session, body),
    view: questionWork.view,
  }),

  command<QuestionInput, QuestionRow>({
    ...questionWork,
    method: 'put',
    path: '/examinations/questions/:questionId',
    shape: shapes.question,
    refusal: (work) => {
      const no = editing(work);
      if (no) return no;
      if (work.body.version === undefined) return fieldsProblem({ version: 'required' });
      return work.row.status === 'retired'
        ? { locked: true, fields: { question: 'retired' } }
        : null;
    },
    run: ({ data, session, row, body }) => {
      const content = contentFrom(body);
      const wrong = questionProblems(data, content);
      if (wrong) return wrong;
      if (!reachesQuestions(data, session, content)) return outOfScope();
      const newest = row.revisions[0]!;
      if (JSON.stringify(newest.content) === JSON.stringify(content)) return;
      // A paper that was handed in keeps the revision it was handed in with.
      row.revisions.unshift({
        revision: newest.revision + 1,
        at: clock.now,
        byId: session.user.id,
        content,
      });
      row.version += 1;
      questionAudit(data, session, row, 'updated');
    },
  }),

  command<QuestionStatusInput, QuestionRow>({
    ...questionWork,
    path: '/examinations/questions/:questionId/status',
    shape: shapes.questionStatus,
    refusal: (work) => {
      const no = editing(work);
      if (no) return no;
      const { row, body } = work;
      const possible =
        row.status === 'draft'
          ? ['active', 'retired']
          : [row.status === 'active' ? 'retired' : 'active'];
      return possible.includes(body.status) ? null : { fields: { question: 'not_possible_now' } };
    },
    run: ({ data, session, row, body }) => {
      row.status = body.status;
      row.version += 1;
      questionAudit(data, session, row, 'status_changed');
    },
  }),

  http.get(url('/examinations/question-papers'), async (info) => {
    const context = await open(info, 'papers.manage', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      { status: ['draft', 'in_review', 'approved', 'locked'] },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const params = queryOf(info.request);
    const rows = context.empty
      ? []
      : data.papers.filter(
          (row) =>
            seesPaper(context.session, row) &&
            (!params.get('status') || params.get('status') === row.status) &&
            (!params.get('examId') || params.get('examId') === row.content.examId),
        );
    return HttpResponse.json(
      paginate(
        [...rows]
          .sort(
            (a, b) =>
              b.updatedAt.localeCompare(a.updatedAt) || b.reference.localeCompare(a.reference),
          )
          .map((row) => paperSummary(data, row)),
        info.request,
      ),
    );
  }),

  creation<PaperInput, PaperRow>({
    path: '/examinations/question-papers',
    permission: 'papers.manage',
    shape: shapes.paper,
    find: (data, session, paperId) => paperWork.find(data, session, { paperId }),
    create: ({ data, session, body }) => addPaper(data, session, body),
    view: paperWork.view,
  }),

  http.get(url('/examinations/question-papers/:paperId'), async (info) => {
    const context = await open(info, 'papers.manage', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = paperWork.find(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(paperView(data, context.session, row)) : missing();
  }),

  command<PaperInput, PaperRow>({
    ...paperWork,
    method: 'put',
    path: '/examinations/question-papers/:paperId',
    shape: shapes.paper,
    refusal: (work) =>
      paperStep(work, 'edit') ??
      (work.body.version === undefined ? fieldsProblem({ version: 'required' }) : null),
    run: ({ data, session, row, body }) => {
      const content = paperFrom(body);
      const wrong = paperRefusal(data, session, content);
      if (wrong) return wrong;
      row.content = content;
      step(data, session, row, 'updated', 'updated');
    },
  }),

  command<ExamCommand, PaperRow>({
    ...paperWork,
    path: '/examinations/question-papers/:paperId/submission',
    shape: shapes.command,
    refusal: (work) => paperStep(work, 'submit'),
    run: ({ data, session, row }) => {
      const ids = row.content.sections.flatMap((section) =>
        section.items.map((item) => item.questionId),
      );
      row.pinned = ids.map((questionId) => ({
        questionId,
        revision: data.questions.find((item) => item.id === questionId)!.revisions[0]!.revision,
      }));
      row.status = 'in_review';
      row.returned = null;
      row.submittedById = session.user.id;
      step(data, session, row, 'paper_submitted', 'submitted');
      tellAbout(
        data,
        {
          en: `A paper waits for review: ${row.reference}`,
          bn: `প্রশ্নপত্র পর্যালোচনার অপেক্ষায়: ${row.reference}`,
        },
        { permission: 'papers.review' },
        'exam_papers',
      );
    },
  }),

  command<ExamDecision, PaperRow>({
    ...paperWork,
    permission: 'papers.review',
    path: '/examinations/question-papers/:paperId/review',
    shape: shapes.decision,
    refusal: (work) =>
      paperStep(work, 'review') ??
      (work.body.decision === 'rejected' && !work.body.note.trim()
        ? fieldsProblem({ note: 'required' })
        : null),
    run: ({ data, session, row, body }) => {
      const note = body.note.trim();
      if (body.decision === 'approved') {
        row.status = 'approved';
        step(data, session, row, 'paper_approved', 'decided', note);
        tellAuthor(data, row, 'Your paper was approved', 'আপনার প্রশ্নপত্র অনুমোদিত হয়েছে');
        return;
      }
      row.status = 'draft';
      row.returned = note;
      row.pinned = [];
      step(data, session, row, 'paper_returned', 'rejected', note);
      tellAuthor(data, row, 'Your paper came back', 'আপনার প্রশ্নপত্র ফেরত এসেছে');
    },
  }),

  command<ExamCommand, PaperRow>({
    ...paperWork,
    permission: 'papers.review',
    path: '/examinations/question-papers/:paperId/lock',
    shape: shapes.command,
    refusal: (work) => paperStep(work, 'lock'),
    run: ({ data, session, row }) => {
      row.status = 'locked';
      step(data, session, row, 'paper_locked', 'status_changed');
    },
  }),

  command<ExamReasonCommand, PaperRow>({
    ...paperWork,
    path: '/examinations/question-papers/:paperId/revision',
    shape: shapes.reason,
    refusal: (work) => paperStep(work, 'revise'),
    run: ({ data, session, row, body }) => {
      row.earlier.unshift(
        structuredClone({
          revision: row.revision,
          status: row.status,
          at: row.updatedAt,
          byId: row.authorId,
          content: row.content,
          pinned: row.pinned,
        }),
      );
      row.revision += 1;
      row.status = 'draft';
      row.pinned = [];
      step(data, session, row, 'paper_revised', 'updated', body.reason.trim());
      if (row.authorId !== session.user.id) {
        tellAuthor(data, row, 'A new revision was asked for', 'নতুন সংস্করণ চাওয়া হয়েছে');
      }
    },
  }),

  // A POST on purpose. Nothing with the words of a paper has an address somebody could pass on.
  command<PaperAccessInput, PaperRow>({
    ...paperWork,
    path: '/examinations/question-papers/:paperId/access',
    shape: shapes.access,
    run: ({ data, session, row, body }) => {
      addExamEvent(data, session, row.access, `opened_${body.kind}`);
      paperAudit(data, session, row, 'updated', `opened_${body.kind}`);
    },
    view: ({ data, session, row, body }) =>
      printOfPaper(data, session, row, row.access.at(-1)!.id, body.kind === 'answer_key'),
  }),
];
