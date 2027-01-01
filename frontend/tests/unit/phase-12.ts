import { afterEach, beforeEach } from 'vitest';
import type {
  AiDraftSummary,
  AiJob,
  AiLessonConfig,
  AiLessonDraft,
  AiPaperConfig,
  AiPaperDraft,
  AiReportDraft,
  AiSettings,
} from '@/api/types';
import { aiClock } from '@/mocks/ai-clock';
import { pace } from '@/mocks/rules/ai-jobs';
import type { Caller } from './mock-api';
import { get, post, put } from './phase-03';
import { ok } from './phase-06';

/** Class teacher of 9 B, teaches mathematics and is an examination controller too. */
export const nasrin = { account: 'usr_nasrin' };
/** Teaches English, and nothing else. */
export const sadia = { account: 'usr_sadia' };
export const rafiq = { account: 'usr_rafiq' };
export const mahbub = { account: 'usr_mahbub' };
/** Assistant head of the day shift only. */
export const lutfor = { account: 'usr_lutfor' };
export const farhana = { account: 'usr_farhana' };
export const shirin = { account: 'usr_shirin' };
export const tahmid = { account: 'usr_tahmid' };
export const anis = { account: 'usr_anis' };

let count = 0;
export const key = () => `ai-workspace-test-${(count += 1)}`;

const realNow = aiClock.now;
let now = 0;
/** Lets the time of the simulated work pass. */
export const pass = (milliseconds: number) => void (now += milliseconds);

/** A clock that only moves when a test says so. */
export function setUpAiClock() {
  beforeEach(() => {
    now = 1_000_000;
    aiClock.now = () => now;
  });
  afterEach(() => {
    aiClock.now = realNow;
  });
}

export const chapter = (name: string, subject = 'mathematics', level = 'c9') =>
  `chapter-${subject}-${level}-${name}`;

export const paperConfig = (more: Partial<AiPaperConfig> = {}): AiPaperConfig => ({
  classId: 'c9',
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  chapterIds: [chapter('sets'), chapter('algebra')],
  examTypeId: null,
  purpose: 'class_test',
  examId: null,
  examSubjectId: null,
  totalMarks: 30,
  minutes: 60,
  difficulty: 'mixed',
  language: 'en',
  instructions: 'Write neatly.',
  parts: [
    { kind: 'mcq', count: 10, marksEach: 1 },
    { kind: 'short', count: 5, marksEach: 2 },
    { kind: 'creative', count: 1, marksEach: 10 },
  ],
  ...more,
});

export const lessonConfig = (more: Partial<AiLessonConfig> = {}): AiLessonConfig => ({
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  teacherId: 'usr_nasrin',
  chapterId: chapter('algebra'),
  topicIds: ['topic-mathematics-c9-algebra-1'],
  date: '2026-11-25',
  minutes: 45,
  language: 'en',
  objectives: '',
  approach: 'group_work',
  materials: '',
  assessment: 'exit_ticket',
  homework: 'practice',
  ...more,
});

export const start = (path: string, body: object, caller: Caller): Promise<AiJob> =>
  ok(post(`/ai/${path}`, { submissionKey: key(), ...body }, caller), 201);

export const jobOf = (id: string, caller: Caller): Promise<AiJob> =>
  ok(get(`/ai/jobs/${id}`, caller));

/** Starts a job, lets it finish and gives back what it became. */
export async function finished(path: string, body: object, caller: Caller) {
  const job = await start(path, body, caller);
  pass(pace.done);
  return jobOf(job.id, caller);
}

export const paperDraft = (id: string, caller: Caller = nasrin): Promise<AiPaperDraft> =>
  ok(get(`/ai/paper-drafts/${id}`, caller));
export const lessonDraft = (id: string, caller: Caller = nasrin): Promise<AiLessonDraft> =>
  ok(get(`/ai/lesson-drafts/${id}`, caller));
export const reportDraft = (id: string, caller: Caller = nasrin): Promise<AiReportDraft> =>
  ok(get(`/ai/report-drafts/${id}`, caller));

export async function newPaper(more: Partial<AiPaperConfig> = {}, caller: Caller = nasrin) {
  const job = await finished('paper-jobs', paperConfig(more), caller);
  return paperDraft(job.draftIds[0]!, caller);
}
export async function newLesson(more: Partial<AiLessonConfig> = {}, caller: Caller = nasrin) {
  const job = await finished('lesson-jobs', lessonConfig(more), caller);
  return lessonDraft(job.draftIds[0]!, caller);
}
export async function newReport(
  studentId = 'std_rajarbag_tahmid',
  { period = 'month', on = '2026-11-17', caller = nasrin as Caller } = {},
) {
  const body = { sectionId: 'c9-b', studentIds: [studentId], period, on };
  const job = await finished('report-jobs', body, caller);
  return reportDraft(job.draftIds[0]!, caller);
}

/** One step with a draft in the version it was read. */
export const step = (
  kind: 'paper' | 'lesson' | 'report',
  draft: { id: string; version: number },
  path: string,
  more: object = {},
  caller: Caller = nasrin,
) =>
  post(
    `/ai/${kind}-drafts/${draft.id}/${path}`,
    { version: draft.version, submissionKey: key(), ...more },
    caller,
  );

/** Saves the draft as it was read, with what a test changed. */
export const savePaper = (draft: AiPaperDraft, more: object = {}, caller: Caller = nasrin) =>
  put(
    `/ai/paper-drafts/${draft.id}`,
    {
      version: draft.version,
      submissionKey: key(),
      title: draft.title,
      minutes: draft.minutes,
      instructions: draft.instructions,
      sections: draft.sections.map(({ id, title, instructions, items }) => ({
        id,
        title,
        instructions,
        items: items.map(({ origin: _o, hasAnswer: _h, questionId: _q, ...item }) => item),
      })),
      ...more,
    },
    caller,
  );

export async function setUpAi(more: Partial<AiSettings>, caller: Caller = mahbub) {
  const settings: AiSettings = await ok(get('/ai/settings', caller));
  return ok<AiSettings>(put('/ai/settings', { ...settings, ...more }, caller));
}

export const draftsOf = async (caller: Caller, query = ''): Promise<AiDraftSummary[]> =>
  (await ok<{ items: AiDraftSummary[] }>(get(`/ai/drafts?pageSize=100${query}`, caller))).items;

/** How a request was refused, in a few letters. */
export const refusal = ({ status, body }: { status: number; body: { code?: string } }) =>
  `${status} ${body.code}`;
