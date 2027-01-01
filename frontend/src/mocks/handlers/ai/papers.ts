import { http, HttpResponse } from 'msw';
import type {
  AiAnswerKey,
  AiAnswersInput,
  AiBankInput,
  AiCommand,
  AiExamPaperInput,
  AiItemCommand,
  AiPaperDraft,
  AiPaperDraftInput,
  AiPaperItemInput,
  AiRestoreInput,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { clock } from '../../clock';
import {
  anotherQuestion,
  chaptersOf,
  contentOfItem,
  draftProblems,
  isAnswered,
  itemsOf,
  marksOfDraft,
  paperTitle,
  questionInputOf,
} from '../../data/ai/questions';
import type { AiItemRow, AiPaperContentRow, AiPaperDraftRow } from '../../data/ai/types';
import { contentOf, similarTo } from '../../data/exam-papers';
import { examBy, seesExam, subjectOf } from '../../data/examinations';
import { subjectRef } from '../../data/schedule';
import { classRef } from '../../data/students';
import type { Dataset } from '../../data/types';
import { fieldsProblem, missing, url } from '../../http';
import type { Fields } from '../../rules/academics';
import { sameContent } from '../../sent-requests';
import { costs } from '../../rules/ai-jobs';
import { aiShapes as shapes } from '../../rules/ai-shapes';
import { conflict } from '../exam-commands';
import { addPaper, addQuestion } from '../exam-papers';
import {
  addJob,
  aiAudit,
  aiChange,
  answersOf,
  byTool,
  closedBecause,
  isOpen,
  needsReview,
  beginAi,
  restore,
  saveContent,
  settle,
  settled,
  tooMany,
} from './engine';
import { viewOfJob } from './jobs';

const twoDecimals = (value: number) => Number(value.toFixed(2)) === value;

/** The draft as the editor shows it. It says that there is an answer, and never what it is. */
export function paperDraftView(
  data: Dataset,
  session: Session,
  row: AiPaperDraftRow,
): AiPaperDraft {
  const problems = draftProblems(data, row);
  const blocked = problems.some((item) => item.severity === 'blocking');
  const { examId, classId, subjectId } = row.config;
  const exam = examId === null ? undefined : examBy(data, examId);
  const reviewed = row.status === 'reviewed' && isOpen(row);
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reviewedAt: row.reviewedAt,
    versions: row.versions.map(({ number, at, reason }) => ({ number, at, reason })).reverse(),
    runningJobId: row.runningJobId,
    config: row.config,
    class: classRef(data, classId),
    subject: subjectRef(data, subjectId),
    exam: exam && seesExam(data, session, exam) ? { id: exam.id, name: exam.config.name } : null,
    title: row.content.title,
    minutes: row.content.minutes,
    instructions: row.content.instructions,
    marks: marksOfDraft(row.content),
    sections: row.content.sections.map((section) => ({
      ...section,
      items: section.items.map(({ correct: _c, answer: _a, guideline: _g, ...item }, index) => ({
        ...item,
        hasAnswer: isAnswered(section.items[index]!),
        questionId: row.questionIds[item.id] ?? null,
      })),
    })),
    problems,
    paperId: row.paperId,
    may: {
      edit: isOpen(row),
      review: isOpen(row) && row.status === 'draft' && !blocked,
      regenerate: isOpen(row),
      saveQuestions: reviewed && itemsOf(row.content).some((item) => !row.questionIds[item.id]),
      createPaper: reviewed && row.paperId === null && can(session, 'papers.manage'),
      discard: isOpen(row),
    },
  };
}

const sameItem = ({ origin: _, ...one }: AiItemRow, { origin: _o, ...other }: AiItemRow) =>
  sameContent(one, other);

/** Forgets the bank questions of items that read differently from the ones that were saved. */
function unlink(row: AiPaperDraftRow, before: AiPaperContentRow) {
  const then = new Map(itemsOf(before).map((item) => [item.id, item]));
  const now = new Map(itemsOf(row.content).map((item) => [item.id, item]));
  for (const id of Object.keys(row.questionIds)) {
    const [was, is] = [then.get(id), now.get(id)];
    if (!was || !is || !sameItem(was, is)) delete row.questionIds[id];
  }
}

/** The right option stays the right one when options move or one of them is worded better. */
function correctAfter(before: AiItemRow, { kind, options }: AiPaperItemInput) {
  if (kind !== 'mcq' || before.correct === null) return null;
  const moved = options.indexOf(before.options[before.correct]!);
  if (moved >= 0) return moved;
  return options.length === before.options.length ? before.correct : null;
}

function itemFrom(input: AiPaperItemInput, before: AiItemRow | undefined): AiItemRow {
  const cleaned = {
    id: input.id,
    kind: input.kind,
    chapterId: input.chapterId,
    topic: input.topic.trim(),
    difficulty: input.difficulty,
    marks: input.marks,
    text: input.text.trim(),
    options: input.options.map((text) => text.trim()),
  };
  if (!before) return { ...cleaned, origin: 'added', correct: null, answer: '', guideline: '' };
  const next: AiItemRow = {
    ...cleaned,
    origin: before.origin,
    correct: correctAfter(before, cleaned),
    answer: before.answer,
    guideline: before.guideline,
  };
  const same = sameItem(next, before);
  return same || before.origin === 'added' ? next : { ...next, origin: 'edited' };
}

function contentFrom(data: Dataset, row: AiPaperDraftRow, body: AiPaperDraftInput) {
  const fields: Fields = {};
  const ids = body.sections.flatMap((section) => section.items.map((item) => item.id));
  const places = body.sections.map((section) => section.id);
  if (new Set(ids).size < ids.length || new Set(places).size < places.length) {
    fields.sections = 'twice';
  }
  const chapters = new Set(chaptersOf(data, row.config).map((chapter) => chapter.id));
  const known = new Map(itemsOf(row.content).map((item) => [item.id, item]));
  body.sections.forEach(({ items }, index) =>
    items.forEach((item, position) => {
      const at = `sections.${index}.items.${position}`;
      if (!twoDecimals(item.marks)) fields[`${at}.marks`] = 'precision';
      const kept = known.get(item.id)?.chapterId === item.chapterId;
      if (item.chapterId !== null && !kept && !chapters.has(item.chapterId)) {
        fields[`${at}.chapterId`] = 'unknown';
      }
    }),
  );
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);
  const content: AiPaperContentRow = {
    title: body.title.trim(),
    minutes: body.minutes,
    instructions: body.instructions.trim(),
    sections: body.sections.map((section) => ({
      id: section.id,
      title: section.title.trim(),
      instructions: section.instructions.trim(),
      items: section.items.map((item) => itemFrom(item, known.get(item.id))),
    })),
  };
  return content;
}

/**
 * Saves one question through the question bank and by its rules. One that stands there already,
 * word for word and written by the same person, is used again and not added a second time.
 */
function saveItem(data: Dataset, session: Session, row: AiPaperDraftRow, item: AiItemRow) {
  const known = row.questionIds[item.id];
  if (known) return known;
  const content = contentOfItem(row.config, item);
  const same = similarTo(data, content).find(
    (question) =>
      question.authorId === session.user.id && sameContent(contentOf(question), content),
  );
  const question =
    same ??
    addQuestion(data, session, questionInputOf(row.config, item, `ai-${row.id}-${item.id}`));
  if (question instanceof Response) return question;
  row.questionIds[item.id] = question.id;
  return question.id;
}

function saveItems(
  data: Dataset,
  session: Session,
  row: AiPaperDraftRow,
  items: readonly AiItemRow[],
) {
  for (const item of items) {
    const saved = saveItem(data, session, row, item);
    if (saved instanceof Response) return saved;
  }
  return undefined;
}

const find = byTool<AiPaperDraftRow>('question_paper');
const draftWork = {
  permissions: ['ai.questions'] as const,
  find,
  versionOf: (row: AiPaperDraftRow) => row.version,
  view: ({ data, session, row }: { data: Dataset; session: Session; row: AiPaperDraftRow }) =>
    paperDraftView(data, session, row),
};
const path = '/ai/paper-drafts/:draftId';

export const aiPaperHandlers = [
  http.get(url(path), async (info) => {
    const context = await beginAi(info, ['ai.questions']);
    if (context instanceof Response) return context;
    const data = settled(context);
    const row = find(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(paperDraftView(data, context.session, row)) : missing();
  }),

  aiChange<AiPaperDraftInput, AiPaperDraftRow>({
    ...draftWork,
    method: 'put',
    path,
    shape: shapes.paper,
    refusal: ({ row }) => closedBecause(row),
    run: ({ data, session, row, body }) => {
      const content = contentFrom(data, row, body);
      if (content instanceof Response) return content;
      const before = row.content;
      if (sameContent(content, before)) return;
      saveContent(row, content, 'edited');
      unlink(row, before);
      aiAudit(data, session, 'updated', 'ai_draft', row);
    },
  }),

  // Reading the answers is a step of its own, and each time leaves a line in the history.
  http.post(url(`${path}/answer-access`), async (info) => {
    const context = await beginAi(info, ['ai.questions']);
    if (context instanceof Response) return context;
    return context.change((data) => {
      settle(data, context.session);
      const row = find(data, context.session, info.params as Record<string, string>);
      if (!row) return missing();
      aiAudit(data, context.session, 'updated', 'ai_answer_key', row, 'opened');
      const body: AiAnswerKey = { version: row.version, answers: answersOf(row) };
      return HttpResponse.json(body);
    });
  }),

  aiChange<AiAnswersInput, AiPaperDraftRow>({
    ...draftWork,
    method: 'put',
    path: `${path}/answers`,
    shape: shapes.answers,
    refusal: ({ row }) => closedBecause(row),
    run: ({ data, session, row, body }) => {
      const fields: Fields = {};
      const items = new Map(itemsOf(row.content).map((item) => [item.id, item]));
      body.answers.forEach(({ itemId, correct }, index) => {
        const item = items.get(itemId);
        const earlier = body.answers.findIndex((answer) => answer.itemId === itemId);
        if (!item) fields[`answers.${index}.itemId`] = 'unknown';
        else if (earlier !== index) fields[`answers.${index}.itemId`] = 'twice';
        else if (correct !== null && (item.kind !== 'mcq' || correct >= item.options.length)) {
          fields[`answers.${index}.correct`] = 'unknown';
        }
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const answers = new Map(body.answers.map((answer) => [answer.itemId, answer]));
      const before = row.content;
      const sections = before.sections.map((section) => ({
        ...section,
        items: section.items.map((item) => {
          const given = answers.get(item.id);
          return given
            ? {
                ...item,
                correct: given.correct,
                answer: given.answer.trim(),
                guideline: given.guideline.trim(),
              }
            : item;
        }),
      }));
      if (sameContent(sections, before.sections)) return;
      saveContent(row, { ...before, sections }, 'answers');
      unlink(row, before);
      aiAudit(data, session, 'updated', 'ai_answer_key', row);
    },
  }),

  aiChange<AiItemCommand, AiPaperDraftRow>({
    ...draftWork,
    path: `${path}/regeneration`,
    shape: shapes.item,
    refusal: ({ data, session, row, body }) => {
      const no = closedBecause(row);
      if (no) return no;
      if (!itemsOf(row.content).some((item) => item.id === body.itemId)) {
        return fieldsProblem({ itemId: 'unknown' });
      }
      if (tooMany(data, session)) return { fields: { job: 'too_many_running' } };
      return anotherQuestion(data, row, body.itemId)
        ? null
        : { fields: { itemId: 'no_other_question' } };
    },
    run: ({ data, session, row, body }) => {
      const title = paperTitle(data, row.config);
      const job = addJob(data, session, {
        work: {
          tool: 'question_paper',
          kind: 'question_regeneration',
          draftId: row.id,
          itemId: body.itemId,
        },
        title: { en: `One question: ${title.en}`, bn: `একটি প্রশ্ন: ${title.bn}` },
        credits: costs.question,
      });
      if (job.closed === null) row.runningJobId = job.id;
      return job.id;
    },
    view: ({ data, session }, id) => viewOfJob(data, session, id),
    status: 201,
  }),

  aiChange<AiCommand, AiPaperDraftRow>({
    ...draftWork,
    path: `${path}/review`,
    shape: shapes.command,
    refusal: ({ data, row }) => {
      const no = closedBecause(row);
      if (no) return no;
      if (row.status === 'reviewed') return { fields: { draft: 'is_reviewed' } };
      const problem = draftProblems(data, row).find((item) => item.severity === 'blocking');
      return problem ? { fields: { draft: problem.code } } : null;
    },
    run: ({ data, session, row }) => {
      row.status = 'reviewed';
      row.version += 1;
      row.reviewedAt = clock.now;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'verified', 'ai_draft', row);
    },
  }),

  aiChange<AiRestoreInput, AiPaperDraftRow>({
    ...draftWork,
    path: `${path}/restoration`,
    shape: shapes.restore,
    refusal: ({ row }) => closedBecause(row),
    run: (work) => {
      const before = work.row.content;
      const wrong = restore(work, work.body.number);
      if (wrong) return wrong;
      unlink(work.row, before);
    },
  }),

  aiChange<AiBankInput, AiPaperDraftRow>({
    ...draftWork,
    path: `${path}/questions`,
    shape: shapes.bank,
    refusal: ({ row }) => needsReview(row),
    run: ({ data, session, row, body }) => {
      const wanted = new Set(body.itemIds);
      const items = itemsOf(row.content).filter((item) => wanted.has(item.id));
      if (items.length < wanted.size) return fieldsProblem({ itemIds: 'unknown' });
      const wrong = saveItems(data, session, row, items);
      if (wrong) return wrong;
      row.version += 1;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'submitted', 'ai_draft', row);
    },
  }),

  /*
   * Questions and paper are added together or not at all: a refusal anywhere throws away the whole
   * change. The paper begins as a draft. Handing in, review, approval and locking stay where they
   * are, with the people who do them.
   */
  aiChange<AiExamPaperInput, AiPaperDraftRow>({
    ...draftWork,
    path: `${path}/question-paper`,
    shape: shapes.examPaper,
    refusal: ({ row }) =>
      row.paperId === null ? needsReview(row) : { fields: { draft: 'is_handed_over' } },
    run: ({ data, session, row, body }) => {
      const exam = examBy(data, body.examId);
      if (!exam || !seesExam(data, session, exam)) return fieldsProblem({ examId: 'unknown' });
      const subject = subjectOf(exam, body.examSubjectId);
      const { classId, subjectId } = row.config;
      if (subject?.classId !== classId || subject.subjectId !== subjectId) {
        return fieldsProblem({ examSubjectId: 'other_subject' });
      }
      const wrong = saveItems(data, session, row, itemsOf(row.content));
      if (wrong) return wrong;
      const ids = itemsOf(row.content).map((item) => row.questionIds[item.id]!);
      if (new Set(ids).size < ids.length) return conflict('draft', 'same_words');
      const paper = addPaper(data, session, {
        submissionKey: body.submissionKey,
        examId: body.examId,
        examSubjectId: body.examSubjectId,
        title: row.content.title,
        minutes: row.content.minutes,
        instructions: row.content.instructions,
        sections: row.content.sections.map(({ id, title, instructions, items }) => ({
          id,
          title,
          instructions,
          items: items.map((item) => ({
            questionId: row.questionIds[item.id]!,
            marks: item.marks,
          })),
        })),
      });
      if (paper instanceof Response) return paper;
      row.paperId = paper.id;
      row.status = 'handed_over';
      row.version += 1;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'submitted', 'ai_draft', row);
    },
  }),
];
