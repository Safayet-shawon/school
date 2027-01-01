import { http, HttpResponse } from 'msw';
import type {
  AiCancellation,
  AiDraftSummary,
  AiCommand,
  AiJob,
  AiJobRetry,
  AiLessonJobInput,
  AiOverview,
  AiPaperJobInput,
  AiReportJobInput,
  AiSettings,
  Session,
} from '@/api/types';
import { aiClock } from '../../ai-clock';
import { clock } from '../../clock';
import { anyTool, mayUse } from '../../data/ai/access';
import { paperTitle } from '../../data/ai/questions';
import type { AiDraftRow, AiJobRow } from '../../data/ai/types';
import { audit } from '../../data/audit';
import { plain } from '../../data/names';
import { sectionRef, subjectRef } from '../../data/schedule';
import { classRef, studentName } from '../../data/students';
import type { Dataset } from '../../data/types';
import { filtersOf } from '../../filters';
import { missing, open, paginate, queryOf, stale, url } from '../../http';
import {
  chargedFor,
  costs,
  isRunning,
  mayRetry,
  progressOf,
  statusOf,
  tools,
} from '../../rules/ai-jobs';
import { aiShapes as shapes } from '../../rules/ai-shapes';
import { bodyAs } from '../../rules/shape';
import { conflict } from '../exam-commands';
import { checkLesson, checkPaper, checkReport, checkWork } from './checks';
import {
  addJob,
  aiAudit,
  aiChange,
  begin,
  closedBecause,
  findDraft,
  nobody,
  beginAi,
  settled,
  tooMany,
  toolNames,
  usageOf,
} from './engine';

const statuses = [
  'queued',
  'processing',
  'completed',
  'failed',
  'timed_out',
  'cancelled',
  'limit_reached',
];
const draftStatuses = ['draft', 'reviewed', 'handed_over', 'published', 'discarded'];

export function jobView(job: AiJobRow): AiJob {
  const now = aiClock.now();
  const status = statusOf(job, now);
  return {
    id: job.id,
    tool: job.tool,
    kind: job.kind,
    status,
    title: job.title,
    progress: progressOf(job, now),
    attempts: job.attempt,
    credits: job.credits,
    charged: chargedFor(job, now),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    failure:
      status === 'failed' ? (job.closed === 'no_access' ? 'no_access' : 'simulated_failure') : null,
    draftIds: job.draftIds,
    conversationId: 'conversationId' in job.work ? job.work.conversationId : null,
    may: {
      cancel: isRunning(job, now),
      retry: job.closed !== 'no_access' && mayRetry(job, now),
    },
  };
}

const findJob = (data: Dataset, session: Session, id: unknown) =>
  data.aiJobs.find(
    (row) => row.id === id && row.ownerId === session.user.id && mayUse(session, row.tool),
  );

export function draftSummary(data: Dataset, row: AiDraftRow): AiDraftSummary {
  const facts = {
    id: row.id,
    tool: row.tool,
    status: row.status,
    version: row.version,
    updatedAt: row.updatedAt,
  };
  if (row.tool === 'question_paper' || row.tool === 'lesson_plan') {
    const place =
      row.tool === 'question_paper'
        ? classRef(data, row.config.classId).name
        : sectionRef(data, row.config.sectionId).name;
    const subject = subjectRef(data, row.config.subjectId).name;
    return {
      ...facts,
      title: plain(row.content.title),
      about: { en: `${subject.en}, ${place.en}`, bn: `${subject.bn}, ${place.bn}` },
    };
  }
  // The name is looked up when somebody who may read it asks. The draft itself holds only an ID.
  const student = data.students.find((item) => item.id === row.studentId);
  return {
    ...facts,
    title: row.title,
    about: student ? studentName(data, student) : plain(`${row.from} – ${row.to}`),
  };
}

const newest = (a: { updatedAt: string; id: string }, b: { updatedAt: string; id: string }) =>
  b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id, 'en', { numeric: true });

const jobsOf = (data: Dataset, session: Session) =>
  data.aiJobs.filter((row) => findJob(data, session, row.id)).sort(newest);
const draftsOf = (data: Dataset, session: Session) =>
  data.aiDrafts.filter((row) => findDraft(data, session, row.id)).sort(newest);

const busy = { fields: { job: 'too_many_running' } };

export const aiJobHandlers = [
  http.get(url('/ai/overview'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    const { session } = context;
    const data = settled(context);
    const drafts = context.empty
      ? []
      : draftsOf(data, session).filter((row) => row.status !== 'discarded');
    const body: AiOverview = {
      simulated: true,
      usage: usageOf(data, session),
      jobs: (context.empty ? [] : jobsOf(data, session)).slice(0, 5).map(jobView),
      drafts: drafts.slice(0, 5).map((row) => draftSummary(data, row)),
      toReview: drafts.filter((row) => row.status === 'draft').length,
    };
    return HttpResponse.json(body);
  }),

  http.get(url('/ai/usage'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    return HttpResponse.json(usageOf(settled(context), context.session));
  }),

  http.get(url('/ai/settings'), async (info) => {
    const context = await open(info, 'ai.configure');
    if (context instanceof Response) return context;
    return HttpResponse.json(context.read().aiSettings);
  }),

  http.put(url('/ai/settings'), async (info) => {
    const context = await open(info, 'ai.configure');
    if (context instanceof Response) return context;
    const body = await bodyAs<AiSettings>(info.request, shapes.settings);
    if (body instanceof Response) return body;
    return context.change((data) => {
      const before = data.aiSettings;
      if (before.version !== body.version) return stale();
      const { personalLimit, institutionLimit, scenario } = body;
      data.aiSettings = { version: before.version + 1, personalLimit, institutionLimit, scenario };
      const keys = ['personalLimit', 'institutionLimit', 'scenario'] as const;
      audit(data, context.session, {
        action: 'updated',
        resource: 'ai_settings',
        resourceId: 'ai_settings',
        resourceName: { en: 'AI settings', bn: 'এআই সেটিংস' },
        changes: keys
          .filter((key) => before[key] !== body[key])
          .map((field) => ({
            field,
            before: plain(String(before[field])),
            after: plain(String(body[field])),
          })),
      });
      return HttpResponse.json(data.aiSettings);
    });
  }),

  http.get(url('/ai/jobs'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, { tool: tools, status: statuses }, []);
    if (wrong) return wrong;
    const data = settled(context);
    const params = queryOf(info.request);
    const items = (context.empty ? [] : jobsOf(data, context.session))
      .map(jobView)
      .filter(
        (job) =>
          (!params.get('tool') || job.tool === params.get('tool')) &&
          (!params.get('status') || job.status === params.get('status')),
      );
    return HttpResponse.json(paginate(items, info.request));
  }),

  http.get(url('/ai/jobs/:jobId'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    const job = findJob(settled(context), context.session, info.params.jobId);
    return job ? HttpResponse.json(jobView(job)) : missing();
  }),

  aiChange<AiCancellation, AiJobRow>({
    path: '/ai/jobs/:jobId/cancellation',
    permissions: anyTool,
    shape: shapes.cancellation,
    find: (data, session, { jobId }) => findJob(data, session, jobId),
    run: ({ data, session, row, body }) => {
      // Cancelled already is what was asked for. Another attempt is not this one.
      if (row.closed === 'cancelled' && row.attempt === body.attempt) return;
      if (!isRunning(row, aiClock.now())) {
        return conflict('job', `is_${statusOf(row, aiClock.now())}`);
      }
      if (row.attempt !== body.attempt) return stale();
      row.closed = 'cancelled';
      row.updatedAt = clock.now;
      for (const draft of data.aiDrafts) {
        if (draft.runningJobId === row.id) draft.runningJobId = null;
      }
      aiAudit(data, session, 'status_changed', 'ai_generation', row);
    },
    view: ({ row }) => jobView(row),
  }),

  aiChange<AiJobRetry, AiJobRow>({
    path: '/ai/jobs/:jobId/retry',
    permissions: anyTool,
    shape: shapes.retry,
    find: (data, session, { jobId }) => findJob(data, session, jobId),
    refusal: ({ data, session, row, body }) => {
      if (row.attempt !== body.attempt) return stale();
      if (!jobView(row).may.retry) {
        return { fields: { job: `is_${statusOf(row, aiClock.now())}` } };
      }
      if (tooMany(data, session)) return busy;
      if ('draftId' in row.work) {
        const draft = findDraft(data, session, row.work.draftId);
        return draft ? closedBecause(draft) : missing();
      }
      return checkWork(data, session, row.work);
    },
    run: ({ data, session, row }) => {
      row.attempt += 1;
      begin(data, row);
      const { work } = row;
      if ('draftId' in work && row.closed === null) {
        findDraft(data, session, work.draftId)!.runningJobId = row.id;
      }
      aiAudit(data, session, 'updated', 'ai_generation', row);
    },
    view: ({ row }) => jobView(row),
  }),

  aiChange<AiPaperJobInput, object>({
    path: '/ai/paper-jobs',
    permissions: ['ai.questions'],
    shape: shapes.paperJob,
    find: nobody,
    refusal: ({ data, session, body }) =>
      checkPaper(data, session, body) ?? (tooMany(data, session) ? busy : null),
    run: ({ data, session, body: { submissionKey: _, ...config } }) =>
      addJob(data, session, {
        work: { tool: 'question_paper', kind: 'generation', config },
        title: paperTitle(data, config),
        credits: costs.questionPaper,
      }).id,
    view: ({ data, session }, id) => viewOfJob(data, session, id),
    status: 201,
  }),

  aiChange<AiLessonJobInput, object>({
    path: '/ai/lesson-jobs',
    permissions: ['ai.lessons'],
    shape: shapes.lessonJob,
    find: nobody,
    refusal: ({ data, session, body }) =>
      checkLesson(data, session, body) ?? (tooMany(data, session) ? busy : null),
    run: ({ data, session, body: { submissionKey: _, ...config } }) => {
      const [section, subject] = [
        sectionRef(data, config.sectionId).name,
        subjectRef(data, config.subjectId).name,
      ];
      return addJob(data, session, {
        work: { tool: 'lesson_plan', kind: 'generation', config },
        title: {
          en: `Lesson plan: ${subject.en}, ${section.en}`,
          bn: `পাঠ পরিকল্পনা: ${subject.bn}, ${section.bn}`,
        },
        credits: costs.lessonPlan,
      }).id;
    },
    view: ({ data, session }, id) => viewOfJob(data, session, id),
    status: 201,
  }),

  aiChange<AiReportJobInput, object>({
    path: '/ai/report-jobs',
    permissions: ['ai.reports'],
    shape: shapes.reportJob,
    find: nobody,
    refusal: ({ data, session, body }) =>
      checkReport(data, session, body) ?? (tooMany(data, session) ? busy : null),
    run: ({ data, session, body: { submissionKey: _, ...config } }) => {
      const section = sectionRef(data, config.sectionId).name;
      return addJob(data, session, {
        work: { tool: 'guardian_report', kind: 'generation', config },
        // The class and never a student: this line stays in the history.
        title: {
          en: `${toolNames.guardian_report.en}: ${section.en}`,
          bn: `${toolNames.guardian_report.bn}: ${section.bn}`,
        },
        credits: costs.guardianReport * config.studentIds.length,
      }).id;
    },
    view: ({ data, session }, id) => viewOfJob(data, session, id),
    status: 201,
  }),

  http.get(url('/ai/drafts'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, { tool: tools, status: draftStatuses }, []);
    if (wrong) return wrong;
    const data = settled(context);
    const params = queryOf(info.request);
    const [tool, status] = [params.get('tool'), params.get('status')];
    const rows = (context.empty ? [] : draftsOf(data, context.session)).filter(
      (row) =>
        (!tool || row.tool === tool) &&
        (status ? row.status === status : row.status !== 'discarded'),
    );
    return HttpResponse.json(
      paginate(
        rows.map((row) => draftSummary(data, row)),
        info.request,
      ),
    );
  }),

  aiChange<AiCommand, AiDraftRow>({
    path: '/ai/drafts/:draftId/discard',
    permissions: anyTool,
    shape: shapes.command,
    find: (data, session, { draftId }) => findDraft(data, session, draftId),
    refusal: ({ row }) => closedBecause(row),
    versionOf: (row) => row.version,
    run: ({ data, session, row }) => {
      row.status = 'discarded';
      row.version += 1;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'archived', 'ai_draft', row);
    },
    view: ({ data, row }) => draftSummary(data, row),
  }),
];

/** A repeated request shows the job only to whoever may still see it. */
export function viewOfJob(data: Dataset, session: Session, id: string) {
  const job = findJob(data, session, id);
  return job ? jobView(job) : missing();
}
