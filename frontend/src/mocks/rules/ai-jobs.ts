import type { AiAllowance, AiJobStatus, AiTool, AiUsage } from '@/api/types';
import type { AiData, AiJobRow } from '../data/ai/types';

/**
 * How a simulated job runs. Nothing counts down in a browser: what state a job is in follows from
 * the moment it began and the time of the server, so closing a page changes nothing and every
 * reader sees the same. Credits are simulated and belong to no bill.
 */
export const pace = { queued: 500, done: 2600, timeout: 4200 } as const;
export const mostRunning = 2;

/** What each thing costs. A guardian report costs this much for each student. */
export const costs: AiUsage['costs'] = {
  questionPaper: 5,
  question: 1,
  lessonPlan: 3,
  guardianReport: 2,
  assistant: 1,
};

export function statusOf(job: AiJobRow, now: number): AiJobStatus {
  if (job.closed === 'no_access') return 'failed';
  if (job.closed) return job.closed;
  const age = now - job.startedMs;
  if (age < pace.queued) return 'queued';
  if (job.ending === 'times_out') return age < pace.timeout ? 'processing' : 'timed_out';
  if (age < pace.done) return 'processing';
  return job.ending === 'fails' ? 'failed' : 'completed';
}

export const isRunning = (job: AiJobRow, now: number) =>
  ['queued', 'processing'].includes(statusOf(job, now));

/** Over, but what it made has not been put into the records yet. */
export const isDue = (job: AiJobRow, now: number) =>
  !job.closed && statusOf(job, now) === 'completed';

export function progressOf(job: AiJobRow, now: number) {
  const status = statusOf(job, now);
  if (status === 'completed') return 100;
  if (status !== 'processing') return 0;
  const end = job.ending === 'times_out' ? pace.timeout : pace.done;
  const share = (now - job.startedMs - pace.queued) / (end - pace.queued);
  return Math.min(95, Math.max(5, Math.round(share * 100)));
}

/** Only finished work is charged, and each job once, however often it was tried. */
export const chargedFor = (job: AiJobRow, now: number) =>
  statusOf(job, now) === 'completed' ? job.credits : 0;

export const mayRetry = (job: AiJobRow, now: number) =>
  ['failed', 'timed_out', 'cancelled', 'limit_reached'].includes(statusOf(job, now));

export function allowance(
  jobs: readonly AiJobRow[],
  limit: number,
  month: string,
  now: number,
): AiAllowance {
  const own = jobs.filter((job) => job.month === month);
  const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const used = total(own.map((job) => chargedFor(job, now)));
  const reserved = total(own.filter((job) => isRunning(job, now)).map((job) => job.credits));
  return { used, reserved, limit, remaining: Math.max(0, limit - used - reserved) };
}

/** Whether another job fits into both limits. Work that is running counts as if it were done. */
export function fits(
  data: Pick<AiData, 'aiJobs' | 'aiSettings'>,
  ownerId: string,
  credits: number,
  month: string,
  now: number,
) {
  const { personalLimit, institutionLimit } = data.aiSettings;
  const own = data.aiJobs.filter((job) => job.ownerId === ownerId);
  return (
    credits <= allowance(own, personalLimit, month, now).remaining &&
    credits <= allowance(data.aiJobs, institutionLimit, month, now).remaining
  );
}

/** The demonstration can let the first attempt go wrong, and never a later one. */
export function endingOf(
  scenario: AiData['aiSettings']['scenario'],
  attempt: number,
): AiJobRow['ending'] {
  if (attempt > 1 || scenario === 'normal') return 'completes';
  return scenario === 'failure_first' ? 'fails' : 'times_out';
}

export const tools: readonly AiTool[] = [
  'question_paper',
  'lesson_plan',
  'guardian_report',
  'management_report',
  'assistant',
];
