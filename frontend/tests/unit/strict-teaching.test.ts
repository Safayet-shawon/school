// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { record } from '@/mocks/rules/shape';
import { teachingShapes as shapes } from '@/mocks/rules/teaching-shapes';
import { call, setUpMockApi } from './mock-api';
import { saved } from './phase-02';
import { admin, refused, student } from './phase-03';
import { variantsOf } from './request-shapes';

setUpMockApi();

const entries = [
  { studentId: 'someone', status: 'late', minutesLate: 12, leftAt: '11:50', note: 'Note' },
];
type Shape = keyof typeof shapes;
const changes: [string, string, Shape, object][] = [
  ['put', '/attendance/sessions/{sessionId}', 'draft', { version: 0, entries }],
  [
    'post',
    '/attendance/sessions/{sessionId}/submission',
    'submission',
    { version: 0, submissionKey: 'a-key-of-its-own', entries },
  ],
  [
    'post',
    '/attendance/sessions/{sessionId}/corrections',
    'correction',
    { version: 1, reason: 'Wrong roll', entries },
  ],
  [
    'post',
    '/attendance/corrections/{correctionId}/decision',
    'decision',
    { version: 1, decision: 'approved', note: 'Checked' },
  ],
  [
    'put',
    '/classroom/{lessonId}/record',
    'classroomRecord',
    { version: 0, chapterId: 'c', topicIds: ['t'], taught: 'x', notes: 'y', completed: true },
  ],
  [
    'put',
    '/homework/{homeworkId}/follow-up',
    'followUp',
    { version: 0, reviewed: false, students: [{ studentId: 's', mark: 'done', note: 'n' }] },
  ],
];
const send = (method: string, path: string, body: unknown, caller = admin) =>
  call(path.replace(/\{\w+\}/, 'some-id'), caller, {
    method: method.toUpperCase(),
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('every change around a lesson', () => {
  it.each(changes)(
    '%s %s refuses whatever breaks the contract',
    async (method, path, _, body) => {
      const { broken } = variantsOf(path, method, body);
      expect(broken.length).toBeGreaterThan(5);
      const before = saved();
      // Whether an empty reason is right depends on the policy, so the rule itself says so.
      for (const variant of broken.filter((item) => item.name !== 'reason: empty')) {
        const answer = await send(method, path, variant.body);
        const problem = await answer.json();
        expect(answer.status, variant.name).toBe(422);
        expect(problem.code, variant.name).toBe('validation_failed');
        expect(Object.keys(problem.fields ?? {}), variant.name).toContain(variant.at || 'body');
      }
      expect(saved()).toBe(before);
    },
    20_000,
  );

  it.each(changes)('%s %s takes exactly as much as is allowed', (method, path, shape, body) => {
    for (const variant of [{ name: 'as it is', body }, ...variantsOf(path, method, body).atLimit]) {
      const fields = {};
      record(shapes[shape])(variant.body, '', fields);
      expect(fields, variant.name).toEqual({});
    }
  });

  it.each(changes)('%s %s refuses what is no JSON, and strangers first', async (method, path) => {
    const before = saved();
    for (const body of ['{"version": 1', '', 'null', '[]', '"text"']) {
      const answer = await send(method, path, body);
      expect(answer.status).toBe(422);
      expect((await answer.json()).fields).toEqual({ body: 'malformed' });
    }
    expect(saved()).toBe(before);
    await refused(() => send(method, path, '{}', student), 403);
  });
});
