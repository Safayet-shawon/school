// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AiJob, AiLessonDraft, LessonPlan } from '@/api/types';
import { pace } from '@/mocks/rules/ai-jobs';
import { setUpMockApi } from './mock-api';
import { data, get, post, put } from './phase-03';
import { ok } from './phase-06';
import {
  key,
  lessonConfig,
  lessonDraft,
  nasrin,
  newLesson,
  pass,
  rafiq,
  sadia,
  setUpAiClock,
  step,
  refusal,
} from './phase-12';

setUpMockApi();
setUpAiClock();

const ask = (more: object, caller = nasrin) =>
  post('/ai/lesson-jobs', { ...lessonConfig(), submissionKey: key(), ...more }, caller);
const save = (draft: AiLessonDraft, more: object) =>
  put(
    `/ai/lesson-drafts/${draft.id}`,
    { version: draft.version, submissionKey: key(), content: { ...draft.content, ...more } },
    nasrin,
  );

describe('A lesson plan draft', () => {
  it('is complete, and its minutes come out', async () => {
    for (const approach of [
      'discussion',
      'inquiry',
      'group_work',
      'demonstration',
      'practice',
    ] as const) {
      for (const minutes of [20, 45, 90]) {
        const draft = await newLesson({ approach, minutes, language: 'bn' });
        expect(draft, `${approach} ${minutes}`).toMatchObject({
          plannedMinutes: minutes,
          problems: [],
        });
        const { title, objectives, steps, materials, support, homework } = draft.content;
        for (const text of [title, objectives, materials, support, homework]) {
          expect(text.trim()).not.toBe('');
        }
        expect(steps).toHaveLength(3);
        expect(steps.every((item) => item.teacher && item.students && item.minutes > 0)).toBe(true);
      }
    }
  });

  it('follows the rules of the lesson plans from the start', async () => {
    const wrong = async (more: object) => (await ask(more)).body.fields;
    expect(await wrong({ teacherId: 'usr_sadia' })).toEqual({ teacherId: 'not_assigned' });
    expect(await wrong({ chapterId: 'chapter-none' })).toMatchObject({ chapterId: 'unknown' });
    expect(await wrong({ topicIds: ['topic-none'] })).toEqual({ topicIds: 'unknown' });
    expect(await wrong({ date: '2026-11-27' })).toEqual({ date: 'closed_day' });
    expect(await wrong({ date: '2027-06-01' })).toEqual({ date: 'outside' });
    expect(refusal(await ask({}, sadia))).toBe('403 forbidden');
    expect(refusal(await ask({}, rafiq))).toBe('403 forbidden');
  });

  it('can be written again without losing the first one', async () => {
    const draft = await newLesson();
    const job = await ok<AiJob>(step('lesson', draft, 'regeneration'), 201);
    expect(job.kind).toBe('regeneration');
    pass(pace.done);
    const second = await lessonDraft(draft.id);
    expect(second.content).not.toEqual(draft.content);
    expect(second.problems).toEqual([]);
    const back = await ok<AiLessonDraft>(step('lesson', second, 'restoration', { number: 1 }));
    expect(back.content).toEqual(draft.content);
  });

  it('cannot be reviewed while its minutes do not come out', async () => {
    const draft = await newLesson();
    const saved = await ok<AiLessonDraft>(
      save(draft, { introduction: { minutes: 20, text: 'Longer' } }),
    );
    expect(saved).toMatchObject({ problems: ['minutes_differ'], may: { review: false } });
    expect((await step('lesson', saved, 'review')).body.fields).toEqual({
      draft: 'minutes_differ',
    });
  });

  it('becomes one ordinary draft among the lesson plans, after the review', async () => {
    const draft = await newLesson();
    const plans = data().lessonPlans.length;
    expect((await step('lesson', draft, 'lesson-plan', { alongside: false })).body.fields).toEqual({
      draft: 'not_reviewed',
    });
    const checked = await ok<AiLessonDraft>(step('lesson', draft, 'review'));
    const body = { version: checked.version, submissionKey: key(), alongside: false };
    const path = `/ai/lesson-drafts/${draft.id}/lesson-plan`;
    const [one, two] = await Promise.all([post(path, body, nasrin), post(path, body, nasrin)]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(data().lessonPlans).toHaveLength(plans + 1);
    const plan = await ok<LessonPlan>(get(`/lesson-plans/${one.body.lessonPlanId}`, nasrin));
    expect(plan).toMatchObject({ status: 'draft', durationMinutes: 45, mayChange: true });
    expect(plan.activities).toContain(draft.content.steps[0]!.teacher);
    expect(plan.notes).toContain(draft.content.homework);
  });

  it('never touches a plan of the same day, and asks before adding a second', async () => {
    const first = await newLesson();
    const checked = await ok<AiLessonDraft>(step('lesson', first, 'review'));
    await ok(step('lesson', checked, 'lesson-plan', { alongside: false }));
    const saved = structuredClone(data().lessonPlans.at(-1));

    const second = await ok<AiLessonDraft>(
      step('lesson', await newLesson({ approach: 'inquiry' }), 'review'),
    );
    expect(second.sameDay).toBe(1);
    const asked = await step('lesson', second, 'lesson-plan', { alongside: false });
    expect(asked.body).toMatchObject({ code: 'conflict', fields: { alongside: 'needed' } });
    await ok(step('lesson', second, 'lesson-plan', { alongside: true }));
    expect(data().lessonPlans.at(-2)).toEqual(saved);
  });
});
