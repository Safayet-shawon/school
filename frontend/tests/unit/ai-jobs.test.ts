// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AiJob, AiJobPage, AiOverview, AiUsage } from '@/api/types';
import { pace } from '@/mocks/rules/ai-jobs';
import { clock } from '@/mocks/clock';
import { setUpMockApi, type Caller } from './mock-api';
import { change, data, get, post, put } from './phase-03';
import { ok } from './phase-06';
import {
  draftsOf,
  farhana,
  finished,
  jobOf,
  key,
  lessonConfig,
  mahbub,
  nasrin,
  newPaper,
  paperConfig,
  pass,
  rafiq,
  sadia,
  setUpAi,
  setUpAiClock,
  start,
  step,
  refusal,
} from './phase-12';

setUpMockApi();
setUpAiClock();

const usage = (caller: Caller = nasrin): Promise<AiUsage> => ok(get('/ai/usage', caller));
const cancel = (job: AiJob, caller: Caller = nasrin) =>
  post(`/ai/jobs/${job.id}/cancellation`, { attempt: job.attempts }, caller);
const retry = (job: AiJob, caller: Caller = nasrin, submissionKey = key()) =>
  post(`/ai/jobs/${job.id}/retry`, { attempt: job.attempts, submissionKey }, caller);

describe('A simulated generation', () => {
  it('waits, works and completes by the clock of the server', async () => {
    const job = await start('paper-jobs', paperConfig(), nasrin);
    expect(job).toMatchObject({ status: 'queued', progress: 0, charged: 0, credits: 5 });
    expect((await usage()).personal).toMatchObject({ used: 0, reserved: 5, remaining: 55 });

    pass(pace.queued + 100);
    const working = await jobOf(job.id, nasrin);
    expect(working.status).toBe('processing');
    expect(working.progress).toBeGreaterThan(0);

    pass(pace.done);
    const done = await jobOf(job.id, nasrin);
    expect(done).toMatchObject({ status: 'completed', progress: 100, charged: 5 });
    expect(done.draftIds).toHaveLength(1);
    expect((await usage()).personal).toMatchObject({ used: 5, reserved: 0, remaining: 55 });
  });

  it('makes one draft, however often and wherever it is read', async () => {
    const job = await start('paper-jobs', paperConfig(), nasrin);
    pass(pace.done);
    await Promise.all([jobOf(job.id, nasrin), jobOf(job.id, nasrin), usage(), draftsOf(nasrin)]);
    expect(await draftsOf(nasrin)).toHaveLength(1);
    expect((await usage()).personal.used).toBe(5);
  });

  it('counts a request that was sent twice once', async () => {
    const body = { ...paperConfig(), submissionKey: key() };
    const [first, second] = await Promise.all([
      post('/ai/paper-jobs', body, nasrin),
      post('/ai/paper-jobs', body, nasrin),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(first.body.id).toBe(second.body.id);
    expect(data().aiJobs).toHaveLength(1);
    // The same key with other content is no repetition, and neither is the key of another person.
    const other = await post('/ai/paper-jobs', { ...body, minutes: 45 }, nasrin);
    expect(other).toMatchObject({ status: 409 });
    expect(other.body.fields).toEqual({ submissionKey: 'used_for_other_content' });
  });

  it('can be cancelled for nothing, and tried again', async () => {
    const job = await start('paper-jobs', paperConfig(), nasrin);
    const cancelled = await ok<AiJob>(cancel(job));
    expect(cancelled).toMatchObject({ status: 'cancelled', charged: 0, may: { retry: true } });
    expect((await ok<AiJob>(cancel(job))).status).toBe('cancelled');
    pass(pace.done * 2);
    expect((await jobOf(job.id, nasrin)).status).toBe('cancelled');
    expect((await usage()).personal).toMatchObject({ used: 0, reserved: 0 });

    const again = await ok<AiJob>(retry(cancelled));
    expect(again).toMatchObject({ id: job.id, status: 'queued', attempts: 2 });
    pass(pace.done);
    expect((await jobOf(job.id, nasrin)).status).toBe('completed');
    expect((await usage()).personal.used).toBe(5);
    const late = await cancel(again);
    expect(late.body).toMatchObject({ code: 'conflict', fields: { job: 'is_completed' } });
  });

  it.each([
    ['failure_first', 'failed', 'simulated_failure', pace.done],
    ['timeout_first', 'timed_out', null, pace.timeout],
  ] as const)('recovers after %s', async (scenario, status, failure, time) => {
    await setUpAi({ scenario });
    const job = await start('paper-jobs', paperConfig(), nasrin);
    pass(time);
    const ended = await jobOf(job.id, nasrin);
    expect(ended).toMatchObject({ status, failure, charged: 0, draftIds: [] });
    expect((await usage()).personal).toMatchObject({ used: 0, reserved: 0 });

    const sameKey = key();
    const [one, two] = await Promise.all([
      retry(ended, nasrin, sameKey),
      retry(ended, nasrin, sameKey),
    ]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(two.body.attempts).toBe(2);
    // A second window that still shows the first attempt does not start a third.
    expect(refusal(await retry(ended))).toBe('409 stale_record');
    pass(pace.done);
    const done = await jobOf(job.id, nasrin);
    expect(done).toMatchObject({ status: 'completed', charged: 5, attempts: 2 });
    expect(await draftsOf(nasrin)).toHaveLength(1);
  });

  it('does not begin a third one while two are running', async () => {
    await start('paper-jobs', paperConfig(), nasrin);
    await start('lesson-jobs', lessonConfig(), nasrin);
    const third = await post(
      '/ai/lesson-jobs',
      { ...lessonConfig(), submissionKey: key() },
      nasrin,
    );
    expect(third.body).toMatchObject({ code: 'conflict', fields: { job: 'too_many_running' } });
    // Somebody else is not held up by that.
    await start(
      'paper-jobs',
      paperConfig({
        classId: 'c8',
        sectionId: null,
        subjectId: 'english',
        chapterIds: ['chapter-english-c8-reading'],
        totalMarks: 10,
        parts: [{ kind: 'mcq', count: 10, marksEach: 1 }],
      }),
      sadia,
    );
  });
});

describe('The simulated limits', () => {
  it('stop a job before it starts, and let it run once there is room', async () => {
    await setUpAi({ personalLimit: 4 });
    const job = await start('paper-jobs', paperConfig(), nasrin);
    expect(job).toMatchObject({ status: 'limit_reached', charged: 0, may: { cancel: false } });
    pass(pace.done);
    expect(await draftsOf(nasrin)).toHaveLength(0);
    expect((await usage()).personal).toMatchObject({ used: 0, reserved: 0, limit: 4 });
    expect(await ok<AiJob>(retry(job))).toMatchObject({ status: 'limit_reached', attempts: 2 });

    await setUpAi({ personalLimit: 5 });
    const room = await ok<AiJob>(retry(await jobOf(job.id, nasrin)));
    expect(room).toMatchObject({ status: 'queued', attempts: 3 });
    pass(pace.done);
    expect((await jobOf(job.id, nasrin)).charged).toBe(5);
    expect((await usage()).personal.remaining).toBe(0);
  });

  it('count running work, so two requests at once cannot pass a limit together', async () => {
    await setUpAi({ personalLimit: 8 });
    const jobs = await Promise.all([
      start('paper-jobs', paperConfig(), nasrin),
      start('paper-jobs', paperConfig({ minutes: 45 }), nasrin),
    ]);
    expect(jobs.map(({ status }) => status).sort()).toEqual(['limit_reached', 'queued']);
  });

  it('hold for the whole school as well, and begin again with the month', async () => {
    await setUpAi({ institutionLimit: 6 });
    await finished('paper-jobs', paperConfig(), nasrin);
    const other = await start('lesson-jobs', lessonConfig(), nasrin);
    expect(other.status).toBe('limit_reached');
    clock.now = '2026-12-01T09:00:00+06:00';
    expect((await usage()).personal).toMatchObject({ used: 0 });
  });

  it('are set by nobody without the right to do so', async () => {
    const wish = { version: 1, personalLimit: 9999, institutionLimit: 9999, scenario: 'normal' };
    for (const caller of [nasrin, sadia, rafiq]) {
      expect(refusal(await put('/ai/settings', wish, caller))).toBe('403 forbidden');
      expect(refusal(await get('/ai/settings', caller))).toBe('403 forbidden');
    }
    // Numbers about the school and its people are for those who set the limits.
    expect(await usage()).toMatchObject({ institution: null, people: null, simulated: true });
    await finished('paper-jobs', paperConfig(), nasrin);
    expect(await usage(mahbub)).toMatchObject({
      institution: { used: 5 },
      people: [{ used: 5 }],
    });
    await setUpAi({ personalLimit: 10 }, farhana);
    expect(refusal(await put('/ai/settings', wish, mahbub))).toBe('409 stale_record');
    expect(data().audit[0]).toMatchObject({ resource: 'ai_settings', action: 'updated' });
  });
});

describe('The history', () => {
  it('belongs to one person of one school', async () => {
    const draft = await newPaper();
    const jobs = await ok<AiJobPage>(get('/ai/jobs', nasrin));
    const [job] = jobs.items;
    expect(jobs.items).toHaveLength(1);
    for (const caller of [rafiq, mahbub, sadia, { ...nasrin, tenant: 'shapla' }]) {
      for (const path of [`/ai/jobs/${job!.id}`, `/ai/paper-drafts/${draft.id}`]) {
        expect([403, 404], path).toContain((await get(path, caller)).status);
      }
      expect([403, 404]).toContain((await cancel(job!, caller)).status);
      expect([403, 404]).toContain((await retry(job!, caller)).status);
      expect([403, 404]).toContain((await step('paper', draft, 'review', {}, caller)).status);
      const list = await get('/ai/jobs', caller);
      if (list.status === 200) expect(list.body.items).toEqual([]);
    }
  });

  it('filters by tool and by state, and refuses a filter nobody offers', async () => {
    await finished('paper-jobs', paperConfig(), nasrin);
    await start('lesson-jobs', lessonConfig(), nasrin);
    const page = (query: string) => ok<AiJobPage>(get(`/ai/jobs?${query}`, nasrin));
    expect((await page('tool=lesson_plan')).items).toHaveLength(1);
    expect((await page('status=completed')).items[0]!.tool).toBe('question_paper');
    expect((await page('pageSize=1')).pageInfo.total).toBe(2);
    expect(refusal(await get('/ai/jobs?status=anything', nasrin))).toBe('422 validation_failed');
    expect(refusal(await get('/ai/jobs?page=0', nasrin))).toBe('422 validation_failed');
  });

  it('closes together with the right it was made with', async () => {
    const draft = await newPaper();
    const waiting = await start('paper-jobs', paperConfig({ minutes: 50 }), nasrin);
    change((all) => {
      for (const row of all.assignments) {
        if (row.memberId === all.members.find((item) => item.userId === 'usr_nasrin')!.id) {
          row.revokedAt = clock.now;
        }
      }
    });
    pass(pace.done);
    expect([401, 403, 404]).toContain((await get(`/ai/paper-drafts/${draft.id}`, nasrin)).status);
    expect([401, 403, 404]).toContain((await get(`/ai/jobs/${waiting.id}`, nasrin)).status);
    expect(data().aiDrafts).toHaveLength(1);
  });

  it('tells the overview what waits for a person', async () => {
    await newPaper();
    const overview = await ok<AiOverview>(get('/ai/overview', nasrin));
    expect(overview).toMatchObject({ simulated: true, toReview: 1 });
    expect(overview.drafts[0]).toMatchObject({ tool: 'question_paper', status: 'draft' });
  });

  it('names no student and repeats no typed word in the audit', async () => {
    await finished('paper-jobs', paperConfig({ instructions: 'Secret remark 4711' }), nasrin);
    const body = {
      sectionId: 'c9-b',
      studentIds: ['std_rajarbag_tahmid'],
      period: 'month',
      on: '2026-11-17',
    };
    await finished('report-jobs', body, nasrin);
    const lines = data().audit.filter((row) => row.resource.startsWith('ai_'));
    expect(lines.length).toBeGreaterThanOrEqual(3);
    const text = JSON.stringify(lines);
    expect(text).not.toMatch(/4711|Tahmid|তাহমিদ|std_/);
  });
});
