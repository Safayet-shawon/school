import { http, HttpResponse } from 'msw';
import type {
  AiCommand,
  AiLessonContent,
  AiLessonDraft,
  AiLessonDraftInput,
  AiLessonPlanInput,
  AiRestoreInput,
  Session,
} from '@/api/types';
import { clock } from '../../clock';
import {
  chapterFor,
  lessonProblems,
  minutesPlanned,
  planFrom,
  plansThatDay,
} from '../../data/ai/lessons';
import type { AiLessonDraftRow } from '../../data/ai/types';
import { plain } from '../../data/names';
import { personRef, sectionRef, subjectRef } from '../../data/schedule';
import type { Dataset } from '../../data/types';
import { missing, url } from '../../http';
import { costs } from '../../rules/ai-jobs';
import { aiShapes as shapes } from '../../rules/ai-shapes';
import { sameContent } from '../../sent-requests';
import { conflict } from '../exam-commands';
import { addLessonPlan } from '../planning';
import { checkLesson } from './checks';
import {
  addJob,
  aiAudit,
  aiChange,
  byTool,
  closedBecause,
  isOpen,
  needsReview,
  beginAi,
  restore,
  saveContent,
  settled,
  tooMany,
} from './engine';
import { viewOfJob } from './jobs';

function lessonDraftView(data: Dataset, row: AiLessonDraftRow): AiLessonDraft {
  const { config } = row;
  const problems = lessonProblems(row);
  const chapter = chapterFor(data, config);
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reviewedAt: row.reviewedAt,
    versions: row.versions.map(({ number, at, reason }) => ({ number, at, reason })).reverse(),
    runningJobId: row.runningJobId,
    config,
    section: sectionRef(data, config.sectionId),
    subject: subjectRef(data, config.subjectId),
    teacher: personRef(data, config.teacherId),
    chapter: chapter?.title ?? plain('—'),
    topics: (chapter?.topics ?? [])
      .filter((topic) => config.topicIds.includes(topic.id))
      .map((topic) => topic.title),
    content: row.content,
    plannedMinutes: minutesPlanned(row.content),
    problems,
    lessonPlanId: row.lessonPlanId,
    sameDay: plansThatDay(data, config),
    may: {
      edit: isOpen(row),
      review: isOpen(row) && row.status === 'draft' && problems.length === 0,
      regenerate: isOpen(row),
      createPlan: isOpen(row) && row.status === 'reviewed',
      discard: isOpen(row),
    },
  };
}

const cleaned = ({
  title,
  objectives,
  introduction,
  steps,
  assessment,
  ...rest
}: AiLessonContent) => {
  const part = ({ minutes, text }: AiLessonContent['introduction']) => ({
    minutes,
    text: text.trim(),
  });
  return {
    title: title.trim(),
    objectives: objectives.trim(),
    introduction: part(introduction),
    steps: steps.map((step) => ({
      title: step.title.trim(),
      minutes: step.minutes,
      teacher: step.teacher.trim(),
      students: step.students.trim(),
    })),
    assessment: part(assessment),
    materials: rest.materials.trim(),
    support: rest.support.trim(),
    homework: rest.homework.trim(),
  } satisfies AiLessonContent;
};

const find = byTool<AiLessonDraftRow>('lesson_plan');
const draftWork = {
  permissions: ['ai.lessons'] as const,
  find,
  versionOf: (row: AiLessonDraftRow) => row.version,
  view: ({ data, row }: { data: Dataset; session: Session; row: AiLessonDraftRow }) =>
    lessonDraftView(data, row),
};
const path = '/ai/lesson-drafts/:draftId';

export const aiLessonHandlers = [
  http.get(url(path), async (info) => {
    const context = await beginAi(info, ['ai.lessons']);
    if (context instanceof Response) return context;
    const data = settled(context);
    const row = find(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(lessonDraftView(data, row)) : missing();
  }),

  aiChange<AiLessonDraftInput, AiLessonDraftRow>({
    ...draftWork,
    method: 'put',
    path,
    shape: shapes.lesson,
    refusal: ({ row }) => closedBecause(row),
    run: ({ data, session, row, body }) => {
      const content = cleaned(body.content);
      if (sameContent(content, cleaned(row.content))) return;
      saveContent(row, content, 'edited');
      aiAudit(data, session, 'updated', 'ai_draft', row);
    },
  }),

  aiChange<AiCommand, AiLessonDraftRow>({
    ...draftWork,
    path: `${path}/regeneration`,
    shape: shapes.command,
    refusal: ({ data, session, row }) =>
      closedBecause(row) ??
      (tooMany(data, session) ? { fields: { job: 'too_many_running' } } : null) ??
      checkLesson(data, session, row.config),
    run: ({ data, session, row }) => {
      const [section, subject] = [
        sectionRef(data, row.config.sectionId).name,
        subjectRef(data, row.config.subjectId).name,
      ];
      const job = addJob(data, session, {
        work: { tool: 'lesson_plan', kind: 'regeneration', draftId: row.id },
        title: {
          en: `Lesson plan again: ${subject.en}, ${section.en}`,
          bn: `পাঠ পরিকল্পনা আবার: ${subject.bn}, ${section.bn}`,
        },
        credits: costs.lessonPlan,
      });
      if (job.closed === null) row.runningJobId = job.id;
      return job.id;
    },
    view: ({ data, session }, id) => viewOfJob(data, session, id),
    status: 201,
  }),

  aiChange<AiCommand, AiLessonDraftRow>({
    ...draftWork,
    path: `${path}/review`,
    shape: shapes.command,
    refusal: ({ row }) => {
      const no = closedBecause(row);
      if (no) return no;
      if (row.status === 'reviewed') return { fields: { draft: 'is_reviewed' } };
      const [problem] = lessonProblems(row);
      return problem ? { fields: { draft: problem } } : null;
    },
    run: ({ data, session, row }) => {
      row.status = 'reviewed';
      row.version += 1;
      row.reviewedAt = clock.now;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'verified', 'ai_draft', row);
    },
  }),

  aiChange<AiRestoreInput, AiLessonDraftRow>({
    ...draftWork,
    path: `${path}/restoration`,
    shape: shapes.restore,
    refusal: ({ row }) => closedBecause(row),
    run: (work) => restore(work, work.body.number),
  }),

  /*
   * Always a new plan, and a draft. A plan the class already has on that day stays untouched, and
   * the teacher has to say that both are wanted.
   */
  aiChange<AiLessonPlanInput, AiLessonDraftRow>({
    ...draftWork,
    path: `${path}/lesson-plan`,
    shape: shapes.lessonPlan,
    refusal: ({ row }) =>
      row.lessonPlanId === null ? needsReview(row) : { fields: { draft: 'is_handed_over' } },
    run: ({ data, session, row, body }) => {
      if (plansThatDay(data, row.config) > 0 && !body.alongside) {
        return conflict('alongside', 'needed');
      }
      const plan = addLessonPlan(data, session, planFrom(row));
      if (plan instanceof Response) return plan;
      row.lessonPlanId = plan.id;
      row.status = 'handed_over';
      row.version += 1;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'submitted', 'ai_draft', row);
    },
  }),
];
