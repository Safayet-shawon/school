import { http, HttpResponse, type DefaultBodyType } from 'msw';
import type {
  AiAnswer,
  AiTool,
  AiUsage,
  AuditAction,
  LocalizedText,
  Permission,
  Session,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { aiClock } from '../../ai-clock';
import { clock } from '../../clock';
import { mayUse, reachesPaper, reachOf, writesLessons, writesReports } from '../../data/ai/access';
import { answerTo, permissionsFor } from '../../data/ai/assistant';
import { writeLesson } from '../../data/ai/lessons';
import { anotherQuestion, writePaper } from '../../data/ai/questions';
import { reportPeriod, writeReport } from '../../data/ai/reports';
import type {
  AiConversationRow,
  AiDraftRow,
  AiJobRow,
  AiLessonDraftRow,
  AiPaperDraftRow,
  AiReportDraftRow,
} from '../../data/ai/types';
import { audit } from '../../data/audit';
import type { Refusal } from '../../data/discipline';
import { actorName } from '../../data/names';
import { sectionBy } from '../../data/schedule';
import type { Dataset } from '../../data/types';
import { missing, nextId, open, problem, stale, url, type Context } from '../../http';
import {
  allowance,
  costs,
  endingOf,
  fits,
  isDue,
  isRunning,
  mostRunning,
} from '../../rules/ai-jobs';
import { bodyAs, type Check } from '../../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../../sent-requests';
import { conflict, refused } from '../exam-commands';

/** The newest versions a draft keeps. The first one always stays. */
const mostVersions = 30;

export const toolNames: Record<AiTool, LocalizedText> = {
  question_paper: { en: 'Question paper draft', bn: 'প্রশ্নপত্রের খসড়া' },
  lesson_plan: { en: 'Lesson plan draft', bn: 'পাঠ পরিকল্পনার খসড়া' },
  guardian_report: { en: 'Guardian report drafts', bn: 'অভিভাবক প্রতিবেদনের খসড়া' },
  management_report: { en: 'Management report draft', bn: 'ব্যবস্থাপনা প্রতিবেদনের খসড়া' },
  assistant: { en: 'Assistant answer', bn: 'সহকারীর উত্তর' },
};

/** What was done and with which tool. Never a question, an answer, a student or a typed word. */
export const aiAudit = (
  data: Dataset,
  session: Session,
  action: AuditAction,
  resource: 'ai_generation' | 'ai_draft' | 'ai_answer_key' | 'ai_report',
  { id, tool }: { id: string; tool: AiTool },
  reason = '',
) =>
  audit(data, session, { action, resource, resourceId: id, resourceName: toolNames[tool], reason });

/* ------------------------------------------------------------------ Rights */

/**
 * A draft belongs to whoever made it, and stays readable only while the rights it was made with
 * are still there. Nobody else reads it, whatever their role: it is work in progress.
 */
export function ownsDraft(data: Dataset, session: Session, draft: AiDraftRow) {
  if (draft.ownerId !== session.user.id || !mayUse(session, draft.tool)) return false;
  if (draft.tool === 'question_paper') return reachesPaper(data, session, draft.config);
  if (draft.tool === 'lesson_plan') {
    const section = sectionBy(data, draft.config.sectionId);
    return section !== undefined && writesLessons(session, section, draft.config.subjectId);
  }
  if (draft.tool === 'guardian_report') return writesReports(data, session, draft.sectionId);
  return draft.reach === reachOf(session, permissionsFor(draft.intent));
}

export const findDraft = (data: Dataset, session: Session, id: unknown) =>
  data.aiDrafts.find((row) => row.id === id && ownsDraft(data, session, row));

const allowedWork = (data: Dataset, session: Session, { work }: AiJobRow) => {
  if ('draftId' in work) {
    const draft = findDraft(data, session, work.draftId);
    return draft !== undefined && draft.status !== 'discarded';
  }
  if (!mayUse(session, work.tool)) return false;
  if (work.tool === 'question_paper') return reachesPaper(data, session, work.config);
  if (work.tool === 'lesson_plan') {
    const section = sectionBy(data, work.config.sectionId);
    return section !== undefined && writesLessons(session, section, work.config.subjectId);
  }
  return work.tool === 'assistant' || writesReports(data, session, work.config.sectionId);
};

/* --------------------------------------------------------------- Versions */

type Reason = AiDraftRow['versions'][number]['reason'];

/** Keeps the content as a version of its own. Work that was checked has to be checked again. */
export function saveContent<Row extends AiDraftRow>(
  row: Row,
  content: Row['content'],
  reason: Reason,
) {
  row.version += 1;
  row.updatedAt = clock.now;
  row.status = 'draft';
  row.reviewedAt = null;
  row.content = content;
  const versions = row.versions as {
    number: number;
    at: string;
    reason: Reason;
    content: unknown;
  }[];
  versions.push({
    number: versions.at(-1)!.number + 1,
    at: clock.now,
    reason,
    content: structuredClone(content),
  });
  if (versions.length > mostVersions) versions.splice(1, 1);
}

const fresh = <Content>(data: Dataset, ownerId: string, content: Content) => ({
  id: nextId(data, 'aid'),
  version: 1,
  ownerId,
  status: 'draft' as const,
  createdAt: clock.now,
  updatedAt: clock.now,
  reviewedAt: null,
  content,
  versions: [
    { number: 1, at: clock.now, reason: 'generated' as const, content: structuredClone(content) },
  ],
  runningJobId: null,
  rounds: 0,
});

export function addReportDraft(
  data: Dataset,
  session: Session,
  facts: Pick<
    AiReportDraftRow,
    | 'tool'
    | 'title'
    | 'from'
    | 'to'
    | 'studentId'
    | 'sectionId'
    | 'figures'
    | 'sources'
    | 'intent'
    | 'reach'
  >,
  content: AiReportDraftRow['content'],
) {
  const row: AiReportDraftRow = {
    ...fresh(data, session.user.id, content),
    ...facts,
    publication: null,
  };
  data.aiDrafts.push(row);
  aiAudit(data, session, 'created', 'ai_draft', row);
  return row;
}

/* -------------------------------------------------------------------- Jobs */

const reportTitles = {
  week: { en: 'Weekly report', bn: 'সাপ্তাহিক প্রতিবেদন' },
  month: { en: 'Monthly report', bn: 'মাসিক প্রতিবেদন' },
};

/** Puts what a finished job made into the records. It happens once, on the next request. */
function finish(data: Dataset, session: Session, job: AiJobRow) {
  const { work } = job;
  const owner = session.user.id;
  if (work.kind === 'question_regeneration') {
    const draft = findDraft(data, session, work.draftId) as AiPaperDraftRow;
    const item = anotherQuestion(data, draft, work.itemId);
    if (item) {
      const sections = draft.content.sections.map((section) => ({
        ...section,
        items: section.items.map((row) => (row.id === item.id ? item : row)),
      }));
      // Another question is another record of the bank.
      delete draft.questionIds[item.id];
      saveContent(draft, { ...draft.content, sections }, 'regenerated');
    }
    draft.rounds += 1;
    job.draftIds = [draft.id];
  } else if (work.kind === 'regeneration') {
    const draft = findDraft(data, session, work.draftId) as AiLessonDraftRow;
    draft.rounds += 1;
    saveContent(draft, writeLesson(data, draft.config, draft.rounds), 'regenerated');
    job.draftIds = [draft.id];
  } else if (work.tool === 'question_paper') {
    const row: AiPaperDraftRow = {
      ...fresh(data, owner, writePaper(data, work.config)),
      tool: 'question_paper',
      config: work.config,
      questionIds: {},
      paperId: null,
    };
    data.aiDrafts.push(row);
    job.draftIds = [row.id];
  } else if (work.tool === 'lesson_plan') {
    const row: AiLessonDraftRow = {
      ...fresh(data, owner, writeLesson(data, work.config, 0)),
      tool: 'lesson_plan',
      config: work.config,
      lessonPlanId: null,
    };
    data.aiDrafts.push(row);
    job.draftIds = [row.id];
  } else if (work.tool === 'guardian_report') {
    const { sectionId, studentIds } = work.config;
    const { from, to } = reportPeriod(data, work.config);
    job.draftIds = studentIds.map((studentId) => {
      const { sections, figures, sources } = writeReport(data, session, {
        studentId,
        sectionId,
        from,
        to,
      });
      const title = reportTitles[work.config.period];
      const facts = {
        title,
        from,
        to,
        studentId,
        sectionId,
        figures,
        sources,
        intent: null,
        reach: '',
      };
      return addReportDraft(data, session, { tool: 'guardian_report', ...facts }, sections).id;
    });
  } else {
    const message = data.aiConversations
      .find((row) => row.id === work.conversationId)
      ?.messages.find((row) => row.id === work.messageId);
    if (message) {
      const { question, intent, from, to } = message;
      message.answer = answerTo(data, session, question, intent, { from, to });
      message.reach = reachOf(session, permissionsFor(intent));
    }
  }
}

/** Jobs of this person that ended since the last request, and drafts that still wait for them. */
const unsettled = (data: Dataset, session: Session) => {
  const now = aiClock.now();
  const own = (row: { ownerId: string }) => row.ownerId === session.user.id;
  return {
    jobs: data.aiJobs.filter((job) => own(job) && isDue(job, now)),
    drafts: data.aiDrafts.filter((draft) => {
      const job = data.aiJobs.find((row) => row.id === draft.runningJobId);
      return own(draft) && draft.runningJobId !== null && !(job && isRunning(job, now));
    }),
  };
};

/** The rights are asked again at the end: they may have changed while the job ran. */
export function settle(data: Dataset, session: Session) {
  const { jobs, drafts } = unsettled(data, session);
  for (const draft of drafts) draft.runningJobId = null;
  for (const job of jobs) {
    const allowed = allowedWork(data, session, job);
    if (allowed) finish(data, session, job);
    job.closed = allowed ? 'completed' : 'no_access';
    job.updatedAt = clock.now;
  }
}

/* ------------------------------------------------------------------- Usage */

export const thisMonth = () => clock.now.slice(0, 7);

export function usageOf(data: Dataset, session: Session): AiUsage {
  const now = aiClock.now();
  const month = thisMonth();
  const { personalLimit, institutionLimit } = data.aiSettings;
  const own = data.aiJobs.filter((job) => job.ownerId === session.user.id);
  const configures = canEverywhere(session, 'ai.configure');
  const owners = [...new Set(data.aiJobs.map((job) => job.ownerId))];
  return {
    simulated: true,
    month,
    personal: allowance(own, personalLimit, month, now),
    // What the whole school used is for those who set its limit.
    institution: configures ? allowance(data.aiJobs, institutionLimit, month, now) : null,
    people: configures
      ? owners
          .map((id) => ({
            person: actorName(data, id),
            used: allowance(
              data.aiJobs.filter((job) => job.ownerId === id),
              personalLimit,
              month,
              now,
            ).used,
          }))
          .filter(({ used }) => used > 0)
      : null,
    running: own.filter((job) => isRunning(job, now)).length,
    mostRunning,
    costs,
  };
}

/** Begins an attempt, or writes down that the credits do not reach. */
export function begin(data: Dataset, job: AiJobRow) {
  const now = aiClock.now();
  job.month = thisMonth();
  job.startedMs = now;
  job.updatedAt = clock.now;
  job.ending = endingOf(data.aiSettings.scenario, job.attempt);
  // Nothing of this job is counted while it is asked whether it fits.
  job.closed = 'limit_reached';
  if (fits(data, job.ownerId, job.credits, job.month, now)) job.closed = null;
}

export const tooMany = (data: Dataset, session: Session) =>
  data.aiJobs.filter((job) => job.ownerId === session.user.id && isRunning(job, aiClock.now()))
    .length >= mostRunning;

export function addJob(
  data: Dataset,
  session: Session,
  { work, title, credits }: Pick<AiJobRow, 'work' | 'title' | 'credits'>,
) {
  const job: AiJobRow = {
    id: nextId(data, 'aij'),
    ownerId: session.user.id,
    tool: work.tool,
    kind: work.kind,
    title,
    work,
    credits,
    month: thisMonth(),
    createdAt: clock.now,
    updatedAt: clock.now,
    attempt: 1,
    startedMs: 0,
    ending: 'completes',
    closed: null,
    draftIds: [],
  };
  begin(data, job);
  data.aiJobs.push(job);
  aiAudit(data, session, 'created', 'ai_generation', job);
  return job;
}

/* ---------------------------------------------------------------- Requests */

type Info = Parameters<typeof open>[0];

/** Opens a request for whoever holds one of these permissions, perhaps only for one class. */
export async function beginAi(info: Info, permissions: readonly Permission[]) {
  const context = await open(info, null);
  if (context instanceof Response) return context;
  return permissions.some((permission) => can(context.session, permission))
    ? context
    : problem(403, 'forbidden', `Requires ${permissions.join(' or ')}`);
}

/** Reads the records after the jobs that ended were put into them. */
export function settled({ session, read, change }: Context) {
  const data = read();
  const { jobs, drafts } = unsettled(data, session);
  if (jobs.length === 0 && drafts.length === 0) return data;
  change((fixed) => settle(fixed, session));
  return read();
}

export interface AiWorkOn<Body, Row> {
  data: Dataset;
  session: Session;
  row: Row;
  body: Body;
  params: Record<string, string>;
}

interface Setup<Body, Row> {
  method?: 'post' | 'put';
  path: string;
  permissions: readonly Permission[];
  shape: Record<string, Check>;
  /** Only what this person may see. Anything else is answered as if it did not exist. */
  find: (data: Dataset, session: Session, params: Record<string, string>) => Row | undefined;
  /** What the record does not allow at the moment. */
  refusal?: (work: AiWorkOn<Body, Row>) => Refusal | Response | null | undefined;
  versionOf?: (row: Row) => number;
  /** Makes the change. It may name the new record the answer is about. */
  run: (work: AiWorkOn<Body, Row>) => Response | string | void;
  view: (work: AiWorkOn<Body, Row>, madeId: string) => DefaultBodyType | Response;
  status?: number;
}

/**
 * One change in the AI workspace. Always in this order: a permission, a body the contract allows,
 * the record as this person may see it, the same request sent before, what the record allows, its
 * version, and only then the change. When any of it says no, nothing at all is saved.
 */
export function aiChange<Body extends object, Row>(setup: Setup<Body, Row>) {
  const { path, permissions, shape, find, refusal, versionOf, run, view, status = 200 } = setup;
  return http[setup.method ?? 'post'](url(path), async (info) => {
    const context = await beginAi(info, permissions);
    if (context instanceof Response) return context;
    const print = printOf(info.request, await bodyForPrint(info.request));
    const body = await bodyAs<Body>(info.request, shape);
    if (body instanceof Response) return body;
    const { session } = context;
    const params = info.params as Record<string, string>;
    const key = 'submissionKey' in body ? String(body.submissionKey) : null;
    return context.change((data) => {
      settle(data, session);
      const row = find(data, session, params);
      if (row === undefined) return missing();
      const work = { data, session, row, body, params };
      const answer = (madeId: string) => {
        const result = view(work, madeId);
        return result instanceof Response ? result : HttpResponse.json(result, { status });
      };
      if (key) {
        const before = sentBefore(data.aiRequests, session, key, print);
        if (before instanceof Response) return before;
        if (before !== undefined) return answer(before);
      }
      const no = refusal?.(work);
      if (no) return no instanceof Response ? no : refused(no);
      if (versionOf && 'version' in body && body.version !== versionOf(row)) return stale();
      const made = run(work);
      if (made instanceof Response) return made;
      if (key) {
        data.aiRequests.push({ key, byId: session.user.id, print, recordId: made ?? '' });
      }
      return answer(made ?? '');
    });
  });
}

/** For requests that start something and have no record to begin with. */
export const nobody = () => ({});

/* ------------------------------------------------------------ Draft steps */

export const isOpen = (draft: AiDraftRow) =>
  ['draft', 'reviewed'].includes(draft.status) && draft.runningJobId === null;

/** Why a draft cannot be worked on now. */
export function closedBecause(draft: AiDraftRow): Refusal | null {
  if (draft.runningJobId !== null) return { fields: { draft: 'running' } };
  return isOpen(draft) ? null : { locked: true, fields: { draft: `is_${draft.status}` } };
}

export const needsReview = (draft: AiDraftRow): Refusal | null =>
  closedBecause(draft) ??
  (draft.status === 'reviewed' ? null : { fields: { draft: 'not_reviewed' } });

export const byTool =
  <Row extends AiDraftRow>(...wanted: Row['tool'][]) =>
  (data: Dataset, session: Session, { draftId }: Record<string, string>) => {
    const draft = findDraft(data, session, draftId);
    return draft && (wanted as string[]).includes(draft.tool) && draft.status !== 'discarded'
      ? (draft as Row)
      : undefined;
  };

/** Returns to an earlier version. That one stays, and what was there until now stays as well. */
export function restore<Row extends AiDraftRow>(
  { data, session, row }: { data: Dataset; session: Session; row: Row },
  number: number,
) {
  const version = row.versions.find((item) => item.number === number);
  if (!version || version === row.versions.at(-1)) return conflict('number', 'unknown');
  saveContent(row, structuredClone(version.content) as Row['content'], 'restored');
  aiAudit(data, session, 'restored', 'ai_draft', row);
  return undefined;
}

export const conversationOf = (data: Dataset, session: Session, id: unknown) =>
  data.aiConversations.find(
    (row: AiConversationRow) =>
      row.id === id && row.ownerId === session.user.id && mayUse(session, 'assistant'),
  );

export const answersOf = (draft: AiPaperDraftRow): AiAnswer[] =>
  draft.content.sections.flatMap(({ items }) =>
    items.map(({ id, correct, answer, guideline }) => ({ itemId: id, correct, answer, guideline })),
  );
