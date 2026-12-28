import { expect } from 'vitest';
import type { DisciplineCase, IncidentInput } from '@/api/types';
import type { Caller } from './mock-api';
import { get, nasrin, post } from './phase-03';
import { sadia, today } from './phase-04';

/** Assistant head of the morning shift. The day shift belongs to somebody else. */
export const nurjahan = { account: 'usr_nurjahan' };
export const tahmidId = 'std_rajarbag_tahmid';
/** Today's English lesson of 9-B, and its mathematics after the break. */
export const lessonsToday = async (caller: Caller = nasrin) =>
  (await get(`/discipline/courses/c9-b?date=${today}`, caller)).body;

let count = 0;
export const newKey = () => `discipline-test-${(count += 1)}`;

export const incident = (more: Partial<IncidentInput> = {}): IncidentInput => ({
  submissionKey: newKey(),
  studentId: tahmidId,
  sectionId: 'c9-b',
  subjectId: 'english',
  lessonId: null,
  occurredOn: today,
  category: 'homework',
  description: 'The essay for today was not handed in, and no reason was given.',
  evidence: { kind: 'written_note', reference: 'Class diary, page 14', note: '' },
  reviewBy: '2026-11-19',
  task: {
    instructions: 'Hand in the essay.',
    dueOn: today,
    reviewerId: 'usr_nasrin',
    reviewLessonId: null,
  },
  ...more,
});

export async function reported(
  more: Partial<IncidentInput> = {},
  caller: Caller = sadia,
): Promise<DisciplineCase> {
  const answer = await post('/discipline/incidents', incident(more), caller);
  expect(answer.status, JSON.stringify(answer.body)).toBe(201);
  return answer.body;
}

export const caseOf = async (id: string, caller: Caller): Promise<DisciplineCase> => {
  const answer = await get(`/discipline/cases/${id}`, caller);
  expect(answer.status).toBe(200);
  return answer.body;
};

/** Takes one step in a case as it stands now. */
export async function step(id: string, path: string, body: object, caller: Caller) {
  const { summary } = await caseOf(id, caller);
  return post(
    `/discipline/cases/${id}/${path}`,
    { version: summary.version, submissionKey: newKey(), ...body },
    caller,
  );
}
export async function done(id: string, path: string, body: object, caller: Caller) {
  const answer = await step(id, path, body, caller);
  expect(answer.status, `${path}: ${JSON.stringify(answer.body)}`).toBeLessThan(300);
  return answer.body as DisciplineCase;
}

export async function verify(
  kase: DisciplineCase,
  result: 'completed' | 'incomplete' | 'deferred',
  caller: Caller = nasrin,
  note = 'Looked at it in class.',
) {
  const task = (await caseOf(kase.summary.id, caller)).tasks[0]!;
  return post(
    `/discipline/tasks/${task.id}/verification`,
    { version: task.version, submissionKey: newKey(), result, note },
    caller,
  );
}

/** A case that reached the class teacher, the way the rules allow it. */
export async function atClassTeacher() {
  const kase = await reported();
  expect((await verify(kase, 'incomplete')).status).toBe(200);
  return done(
    kase.summary.id,
    'escalations',
    { toLevel: 2, reason: 'The essay is still missing.' },
    nasrin,
  );
}
/** On to the assistant head, after support that did not help enough. */
export async function atAssistantHead() {
  const { summary } = await atClassTeacher();
  const helped = await done(
    summary.id,
    'interventions',
    { kind: 'mentoring', plan: 'A talk each week.', followUpOn: today },
    nasrin,
  );
  await done(
    summary.id,
    `interventions/${helped.interventions[0]!.id}/outcome`,
    { outcome: 'not_improved', note: 'Nothing changed.' },
    nasrin,
  );
  return done(summary.id, 'escalations', { toLevel: 3, reason: 'More help is needed.' }, nasrin);
}
export async function atPrincipal() {
  const { summary } = await atAssistantHead();
  const helped = await done(
    summary.id,
    'interventions',
    { kind: 'behaviour_plan', plan: 'A plan for two weeks.', followUpOn: today },
    nurjahan,
  );
  await done(
    summary.id,
    `interventions/${helped.interventions.find((item) => item.mayClose)!.id}/outcome`,
    { outcome: 'not_improved', note: 'The plan was not kept.' },
    nurjahan,
  );
  return done(summary.id, 'escalations', { toLevel: 4, reason: 'A decision is due.' }, nurjahan);
}
