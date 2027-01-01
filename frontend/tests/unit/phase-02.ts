import { expect } from 'vitest';
import { readDataset } from '@/mocks/data/store';
import type { ApplicationSubmission } from '@/api/types';
import { changeDataset } from '@/mocks/data/store';
import type { Dataset } from '@/mocks/data/types';
import { call, send, type Caller, testBrowser } from './mock-api';

export const admin = { account: 'usr_farhana' };
export const principal = { account: 'usr_mahbub' };
/** May review applications, but may not decide or enroll. */
export const reviewer = { account: 'usr_rubina' };
export const student = { account: 'usr_tahmid' };
export const guardian = { account: 'usr_shirin' };

export const text = (en: string, bn = en) => ({ en, bn });

export async function answerOf(response: Response) {
  const body = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}
export const get = async (path: string, caller: Caller = admin) =>
  answerOf(await call(path, caller));
export const post = async (path: string, body: unknown, caller: Caller = admin) =>
  answerOf(await send(path, body, caller));

const schools = ['rajarbag', 'shapla', 'meghna'];
/** Everything saved for every school, to compare before and after a request. */
export const saved = () => JSON.stringify(schools.map((slug) => readDataset(testBrowser, slug)));

/** Runs a request that has to be refused, and proves that it changed nothing at any school. */
export async function refused(
  request: () => Promise<{ status: number; body: unknown } | Response>,
  status?: number,
) {
  const before = saved();
  const answer = await request();
  const result = answer instanceof Response ? await answerOf(answer) : answer;
  expect(result.status).toBeGreaterThanOrEqual(400);
  if (status) expect(result.status).toBe(status);
  expect(saved()).toBe(before);
  return result as { status: number; body: { code: string; fields?: Record<string, string> } };
}

export const change = (edit: (data: Dataset) => void, slug = 'rajarbag') =>
  changeDataset(testBrowser, slug, (data) => {
    edit(data);
  });
export const data = (slug = 'rajarbag') => readDataset(testBrowser, slug);

let form = 0;
export const submission = (more: Partial<ApplicationSubmission> = {}): ApplicationSubmission => ({
  submissionKey: `test-submission-${String((form += 1)).padStart(4, '0')}`,
  cycleId: 'admission-2027',
  classId: 'c6',
  groupId: null,
  shiftId: 'morning',
  campusId: 'campus-main',
  student: {
    name: text(`Test Child ${form}`, `পরীক্ষা শিশু ${form}`),
    dateOfBirth: '2015-03-08',
    gender: 'female',
    address: 'House 1, invented address',
  },
  guardians: [
    {
      name: text('Test Guardian', 'পরীক্ষা অভিভাবক'),
      relationship: 'mother',
      phone: '01000-222333',
      primary: true,
    },
  ],
  documents: [
    { kind: 'birth_registration', contentType: 'application/pdf', size: 120_000 },
    { kind: 'student_photo', contentType: 'image/jpeg', size: 80_000 },
  ],
  declaration: { accurate: true, privacy: true },
  ...more,
});

export const applications = '/admissions/applications';

/** Sends an application the way a family does, and finds it again as the school. */
export async function applied(more: Partial<ApplicationSubmission> = {}) {
  const input = submission(more);
  const receipt = await post('/public/admissions/applications', input, {});
  expect(receipt.status).toBe(201);
  const row = data().applications.find((item) => item.reference === receipt.body.reference)!;
  return { id: row.id, reference: row.reference, input };
}

/** Takes an application through every step up to a decision that can be made. */
export async function reviewed(more: Partial<ApplicationSubmission> = {}) {
  const { id, reference, input } = await applied(more);
  const path = `${applications}/${id}`;
  let version = 1;
  const next = async (step: string, body: object) => {
    const answer = await post(`${path}${step}`, { version, ...body });
    expect(answer.status).toBeLessThan(300);
    version = answer.body.version;
    return answer.body;
  };
  let view = await next('/review', { step: 'start', message: '', documents: [] });
  for (const file of view.files) {
    await next(`/documents/${file.id}`, { status: 'verified', note: '' });
  }
  view = await next('/assessments', { heldOn: '2026-11-20', note: '' });
  await next(`/assessments/${view.assessments[0].id}`, {
    status: 'completed',
    score: 70,
    note: '',
  });
  return { id, reference, input, path, version };
}

export async function accepted(more: Partial<ApplicationSubmission> = {}) {
  const row = await reviewed(more);
  const answer = await post(`${row.path}/decision`, {
    version: row.version,
    decision: 'accepted',
    reason: '',
    exceptional: false,
  });
  expect(answer.status).toBe(200);
  return { ...row, version: answer.body.version as number };
}

export const place = (more: object = {}) => ({
  sectionId: 'c6-a-2027',
  sessionId: 'session-school-2027',
  roll: 1,
  institutionalId: 'STU-70001',
  start: 'active',
  ...more,
});

export async function enrolled(more: object = {}, form: Partial<ApplicationSubmission> = {}) {
  const row = await accepted(form);
  const answer = await post(`${row.path}/enrollment`, { version: row.version, ...place(more) });
  expect(answer.status).toBe(201);
  return { ...row, registration: answer.body, studentId: answer.body.studentId as string };
}

/** Gives someone rights over one part of the school, as an administrator would. */
export async function delegate(person: string, scope: object, permissions: string[]) {
  const answer = await post('/access/assignments', {
    memberId: `mbr_rajarbag_${person}`,
    role: 'delegated_admin',
    scope,
    permissions,
    endsOn: '2026-12-31',
  });
  expect(answer.status).toBe(201);
}
