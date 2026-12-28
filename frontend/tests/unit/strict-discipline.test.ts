// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { disciplineShapes as shapes } from '@/mocks/rules/discipline-shapes';
import { record } from '@/mocks/rules/shape';
import { call, setUpMockApi } from './mock-api';
import { saved } from './phase-02';
import { guardian, principal, refused, student } from './phase-03';
import { sadia, today } from './phase-04';
import { incident } from './phase-05';
import { variantsOf } from './request-shapes';

setUpMockApi();

const command = { version: 0, submissionKey: 'a-key-of-its-own' };
const why = { ...command, reason: 'A reason' };
const task = { instructions: 'Do it', dueOn: today, reviewerId: 'u', reviewLessonId: 'l' };
const inCase = '/discipline/cases/{caseId}';
const ofStudent = '/discipline/clearance/{studentId}';
const changes: [string, keyof typeof shapes, object, object][] = [
  ['/discipline/incidents', 'incident', incident({ lessonId: 'l' }), sadia],
  [`${inCase}/tasks`, 'task', { ...command, ...task }, principal],
  [
    `${inCase}/tasks/{taskId}/change`,
    'taskChange',
    { ...why, change: 'reschedule', dueOn: today, reviewLessonId: 'l' },
    principal,
  ],
  [`${inCase}/reviews`, 'review', { ...command, note: 'Seen', reviewBy: today }, principal],
  [
    `${inCase}/interventions`,
    'intervention',
    { ...command, kind: 'mentoring', plan: 'Plan', followUpOn: today },
    principal,
  ],
  [
    `${inCase}/interventions/{interventionId}/outcome`,
    'interventionOutcome',
    { ...command, outcome: 'improved', note: 'Better' },
    principal,
  ],
  [`${inCase}/escalations`, 'escalation', { ...why, toLevel: 2 }, principal],
  [
    `${inCase}/contacts`,
    'contact',
    { ...command, kind: 'information', message: 'Hello', answerBy: today },
    principal,
  ],
  [`${inCase}/meetings`, 'meeting', { ...command, purpose: 'Talk' }, principal],
  [
    `${inCase}/meetings/{meetingId}/schedule`,
    'schedule',
    { ...why, date: today, startsAt: '10:00', endsAt: '10:30', place: 'Room' },
    principal,
  ],
  [
    `${inCase}/meetings/{meetingId}/outcome`,
    'meetingOutcome',
    {
      ...command,
      attended: true,
      guardianIds: ['g'],
      outcome: 'Agreed',
      internalNote: 'n',
      followUp: 'f',
    },
    principal,
  ],
  [`${inCase}/meetings/{meetingId}/cancellation`, 'reason', why, principal],
  [`${inCase}/resolution`, 'resolution', { ...why, outcome: 'improved' }, principal],
  [`${inCase}/reopening`, 'reason', why, principal],
  [
    `${inCase}/corrections`,
    'correction',
    { ...why, category: 'homework', description: 'Text' },
    principal,
  ],
  [
    `${inCase}/corrections/{correctionId}/decision`,
    'correctionDecision',
    { ...command, decision: 'approved', note: 'n' },
    principal,
  ],
  [
    '/discipline/tasks/{taskId}/verification',
    'verification',
    { ...command, result: 'completed', note: 'n' },
    sadia,
  ],
  [`${ofStudent}/review`, 'reason', why, principal],
  [`${ofStudent}/decision`, 'clearanceDecision', { ...why, decision: 'clear' }, principal],
  [`${ofStudent}/override`, 'reason', why, principal],
  [
    '/discipline/exports',
    'export',
    {
      from: today,
      to: today,
      state: 'open',
      level: 1,
      yearId: 'y',
      campusId: 'c',
      shiftId: 's',
      classId: 'c',
      sectionId: 's',
    },
    principal,
  ],
  [
    '/me/discipline/contacts/{contactId}/acknowledgement',
    'acknowledgement',
    { note: 'n' },
    guardian,
  ],
  [
    '/me/discipline/meetings/{meetingId}/answer',
    'answer',
    { version: 0, answer: 'confirmed', note: 'n' },
    guardian,
  ],
];

const send = (path: string, body: unknown, caller: object) =>
  call(path.replace(/\{\w+\}/g, 'some-id'), caller, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('every change about discipline', () => {
  it.each(changes)(
    '%s refuses whatever breaks the contract',
    async (path, _, body, caller) => {
      const { broken } = variantsOf(path, 'post', body);
      expect(broken.length).toBeGreaterThan(2);
      const before = saved();
      for (const variant of broken) {
        const answer = await send(path, variant.body, caller);
        const problem = await answer.json();
        expect(answer.status, variant.name).toBe(422);
        expect(problem.code, variant.name).toBe('validation_failed');
        expect(Object.keys(problem.fields ?? {}), variant.name).toContain(variant.at || 'body');
      }
      expect(saved()).toBe(before);
    },
    20_000,
  );

  it.each(changes)('%s takes exactly as much as is allowed', (path, shape, body) => {
    for (const variant of [{ name: 'as it is', body }, ...variantsOf(path, 'post', body).atLimit]) {
      const fields = {};
      record(shapes[shape])(variant.body, '', fields);
      expect(fields, variant.name).toEqual({});
    }
  });

  it.each(changes)(
    '%s refuses what is no JSON, and strangers first',
    async (path, _, _body, caller) => {
      for (const body of ['{"version": 1', '', 'null', '[]', '"text"']) {
        const answer = await send(path, body, caller);
        expect(answer.status).toBe(422);
        expect((await answer.json()).fields).toEqual({ body: 'malformed' });
      }
      await refused(() => send(path, '{}', student), 403);
    },
  );
});
