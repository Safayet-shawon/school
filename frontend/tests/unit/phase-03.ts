import { expect } from 'vitest';
import type { LessonSuggestion, Timetable, TimetableEntry } from '@/api/types';
import { call, type Caller } from './mock-api';
import { admin, answerOf, data, get, post } from './phase-02';

export {
  admin,
  change,
  data,
  delegate,
  get,
  guardian,
  post,
  principal,
  refused,
  student,
} from './phase-02';

/** Assistant head of the day shift: prepares routines, but may not publish them. */
export const assistant = { account: 'usr_lutfor' };
/** Class teacher of 9-B, and mathematics in 9-A, 9-B and 10-A. */
export const nasrin = { account: 'usr_nasrin' };
export const golam = { account: 'usr_golam' };
export const delwar = { account: 'usr_delwar' };

const write =
  (method: string) =>
  async (path: string, body: unknown, caller: Caller = admin) =>
    answerOf(await call(path, caller, { method, body: JSON.stringify(body) }));
export const put = write('PUT');
export const remove = (path: string, caller: Caller = admin) =>
  write('DELETE')(path, undefined, caller);

export const codes = (
  view: { conflicts: { code: string; severity: string }[] },
  severity?: string,
) =>
  view.conflicts
    .filter((item) => !severity || item.severity === severity)
    .map((item) => item.code)
    .sort();

/** A new draft for a section, the way the office starts one. */
export async function draftFor(
  sectionId: string,
  templateId: string,
  caller: Caller = admin,
): Promise<Timetable> {
  const answer = await post('/timetables', { sectionId, templateId, copyFromId: null }, caller);
  expect(answer.status).toBe(201);
  return answer.body;
}

export async function saveEntries(
  view: Pick<Timetable, 'id' | 'version' | 'templateId'>,
  entries: TimetableEntry[],
  caller: Caller = admin,
): Promise<Timetable> {
  const { id, version, templateId } = view;
  const answer = await put(`/timetables/${id}`, { version, templateId, entries }, caller);
  expect(answer.status).toBe(200);
  return answer.body;
}

/** Fills a draft with checked suggestions until every required lesson has a place. */
export async function filled(view: Timetable, caller: Caller = admin): Promise<Timetable> {
  const answer = await post(
    '/timetables/suggestions',
    { timetableId: view.id, templateId: view.templateId, entries: view.entries },
    caller,
  );
  expect(answer.status).toBe(200);
  const entries = answer.body.map(
    ({ remaining: _, ...lesson }: LessonSuggestion, index: number) => ({
      id: `new-${index}`,
      ...lesson,
    }),
  );
  return saveEntries(view, [...view.entries, ...entries], caller);
}

export async function approved(view: Pick<Timetable, 'id' | 'version'>): Promise<Timetable> {
  const answer = await post(`/timetables/${view.id}/review`, {
    version: view.version,
    step: 'approve',
    reason: '',
  });
  expect(answer.status).toBe(200);
  return answer.body;
}

export const publish = (
  items: Pick<Timetable, 'id' | 'version'>[],
  effectiveFrom: string,
  caller: Caller = admin,
) =>
  post(
    '/timetables/publications',
    { items: items.map(({ id, version }) => ({ id, version })), effectiveFrom, note: '' },
    caller,
  );

export const timetable = async (id: string, caller: Caller = admin): Promise<Timetable> =>
  (await get(`/timetables/${id}`, caller)).body;

export const rowOf = (id: string) => data().timetables.find((row) => row.id === id)!;
