// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { setUpMockApi } from './mock-api';
import {
  admin,
  approved,
  assistant,
  change,
  codes,
  data,
  draftFor,
  filled,
  get,
  nasrin,
  post,
  principal,
  publish,
  put,
  refused,
  remove,
  rowOf,
  saveEntries,
  timetable,
} from './phase-03';

setUpMockApi();

const ready = async () => approved(await filled(await draftFor('c8-c', 'periods-day-2026')));

/** A second version of Class 9, Section B, with its lessons copied. */
async function revision() {
  const before = await timetable('routine-c9-b-2');
  const answer = await post('/timetables', {
    sectionId: 'c9-b',
    templateId: before.templateId,
    copyFromId: before.id,
  });
  expect(answer.status).toBe(201);
  return answer.body;
}

describe('from draft to published', () => {
  it('goes through review, publishes from a date and tells the teachers', async () => {
    const row = await ready();
    expect(row.status).toBe('reviewed');
    const answer = await publish([row], '2026-11-22');
    expect(answer.status).toBe(200);
    expect(answer.body[0]).toMatchObject({ state: 'upcoming', effectiveFrom: '2026-11-22' });
    const events = rowOf(row.id).events.map((item) => item.action);
    expect(events).toEqual(['created', 'saved', 'reviewed', 'published']);
    expect(rowOf(row.id).events.at(-1)).toMatchObject({ actorId: 'usr_farhana' });
    expect(data().notifications[0]).toMatchObject({ kind: 'timetable', target: 'routines' });
    expect(data().audit[0]).toMatchObject({ action: 'published', resource: 'timetable' });
  });

  it('does not let a draft skip the review, unless the school switched it off', async () => {
    const draft = await filled(await draftFor('c8-c', 'periods-day-2026'));
    const { body } = await refused(() => publish([draft], '2026-11-22'), 409);
    expect(body.fields).toEqual({ status: 'not_reviewed' });
    change((all) => {
      all.scheduling.requireReview = false;
    });
    expect((await publish([draft], '2026-11-22')).status).toBe(200);
  });

  it('can ask for a second person', async () => {
    change((all) => {
      all.scheduling.separateReviewer = true;
    });
    const draft = await filled(await draftFor('c8-c', 'periods-day-2026'));
    expect(draft.actions).not.toContain('approve');
    const step = { version: draft.version, step: 'approve', reason: '' };
    await refused(() => post(`/timetables/${draft.id}/review`, step), 409);
    expect((await post(`/timetables/${draft.id}/review`, step, principal)).status).toBe(200);
  });

  it('sends a reviewed routine back with a reason, and only then it can be edited', async () => {
    const row = await ready();
    const { templateId, entries, version } = row;
    await refused(() => put(`/timetables/${row.id}`, { version, templateId, entries }), 409);
    const step = { version, step: 'return', reason: '' };
    await refused(() => post(`/timetables/${row.id}/review`, step), 422);
    const back = await post(`/timetables/${row.id}/review`, { ...step, reason: 'Two in a row' });
    expect(back.body).toMatchObject({ status: 'draft' });
    expect(back.body.actions).toContain('edit');
  });

  it('refuses to approve or publish while something clashes', async () => {
    const draft = await timetable('routine-c11-a-1');
    const step = { version: draft.version, step: 'approve', reason: '' };
    const { body } = await refused(() => post(`/timetables/${draft.id}/review`, step), 409);
    expect(body.code).toBe('schedule_conflict');
    expect(Number(body.fields?.count)).toBeGreaterThan(0);

    // It was fine when it was reviewed, and someone took the teacher since.
    const row = await ready();
    change((all) => {
      const lesson = all.timetables.find((item) => item.id === row.id)!.entries[0]!;
      const other = all.timetables.find((item) => item.id === 'routine-c9-a-1')!;
      const p6 = other.entries.find((item) => item.periodId === 'p6')!;
      Object.assign(lesson, { weekday: p6.weekday, periodId: 'p1', teacherId: p6.teacherId });
    });
    const late = await refused(() => publish([row], '2026-11-22'), 409);
    expect(late.body.code).toBe('schedule_conflict');
  });

  it('publishes several at once, or none of them', async () => {
    const good = await ready();
    const next = await approved(await revision());
    await refused(
      () => publish([good, { id: next.id, version: next.version - 1 }], '2026-11-22'),
      409,
    );
    expect(rowOf(good.id).status).toBe('reviewed');
    expect((await publish([good, next], '2026-11-22')).body).toHaveLength(2);
  });

  it('refuses a day in the past, outside the year, or today while one is running', async () => {
    const next = await approved(await revision());
    for (const day of ['2026-11-01', '2027-02-01', '2026-11-17', 'soon']) {
      const { body } = await refused(() => publish([next], day), 422);
      expect(body.fields?.effectiveFrom).toBeTruthy();
    }
    // A section without a routine may begin today.
    expect((await publish([await ready()], '2026-11-17')).status).toBe(200);
  });

  it('refuses a closed year and an archived section', async () => {
    await refused(
      () =>
        post('/timetables', {
          sectionId: 'c9-a-2025',
          templateId: 'periods-morning-2026',
          copyFromId: null,
        }),
      409,
    );
    change((all) => {
      all.sections.find((row) => row.id === 'c8-c')!.status = 'archived';
    });
    const { body } = await refused(() =>
      post('/timetables', {
        sectionId: 'c8-c',
        templateId: 'periods-day-2026',
        copyFromId: null,
      }),
    );
    expect(body.fields).toMatchObject({ sectionId: 'unavailable' });
  });

  it('keeps the periods of one shift away from the other', async () => {
    const { body } = await refused(() =>
      post('/timetables', {
        sectionId: 'c8-c',
        templateId: 'periods-morning-2026',
        copyFromId: null,
      }),
    );
    expect(body.fields).toMatchObject({ templateId: 'required' });
  });
});

describe('versions', () => {
  it('replaces the running one from a date and leaves its lessons as they were', async () => {
    const before = structuredClone(rowOf('routine-c9-b-2').entries);
    const draft = await revision();
    const next = await approved(await saveEntries(draft, draft.entries));
    await publish([next], '2026-11-22');
    const old = rowOf('routine-c9-b-2');
    expect(old).toMatchObject({ status: 'published', effectiveTo: '2026-11-21' });
    expect(old.entries).toEqual(before);

    const on = async (day: string) =>
      (await get(`/schedule?from=${day}&to=${day}&sectionId=c9-b`)).body.days[0].lessons[0]
        ?.timetableId;
    expect(await on('2026-03-02')).toBe('routine-c9-b-1');
    expect(await on('2026-11-18')).toBe('routine-c9-b-2');
    expect(await on('2026-11-22')).toBe(next.id);
  });

  it('allows one open draft for each section', async () => {
    const draft = await revision();
    const again = { sectionId: 'c9-b', templateId: 'periods-morning-2026', copyFromId: null };
    await refused(() => post('/timetables', again), 409);
    expect((await remove(`/timetables/${draft.id}`)).status).toBe(204);
    await refused(() => remove('/timetables/routine-c9-b-2'), 409);
  });

  it('does not publish over a version that begins later', async () => {
    const next = await approved(await revision());
    await publish([next], '2026-11-25');
    const third = await revision();
    const check = await post('/timetables/check', {
      timetableId: third.id,
      templateId: third.templateId,
      entries: third.entries,
      effectiveFrom: '2026-11-22',
    });
    expect(codes(check.body, 'blocking')).toContain('version_overlap');
  });

  it('takes an upcoming version back, and the one before simply goes on', async () => {
    const next = await approved(await revision());
    await publish([next], '2026-11-22');
    const { version } = rowOf(next.id);
    await refused(() => post(`/timetables/${next.id}/withdrawal`, { version, reason: '' }), 422);
    const answer = await post(`/timetables/${next.id}/withdrawal`, { version, reason: 'Too soon' });
    expect(answer.body).toMatchObject({ status: 'withdrawn', state: 'withdrawn' });
    expect(rowOf('routine-c9-b-2').effectiveTo).toBeNull();
    const running = await timetable('routine-c9-b-2');
    await refused(
      () =>
        post(`/timetables/${running.id}/withdrawal`, { version: running.version, reason: 'No' }),
      409,
    );
  });

  it('refuses a version someone else has changed', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026');
    await filled(draft);
    const body = { version: draft.version, templateId: draft.templateId, entries: [] };
    await refused(() => put(`/timetables/${draft.id}`, body), 409);
  });
});

describe('who may do what', () => {
  it('lets the assistant head prepare the day shift and nothing else', async () => {
    const draft = await filled(await draftFor('c8-c', 'periods-day-2026', assistant), assistant);
    expect(draft.actions).toEqual(['edit', 'discard']);
    const step = { version: draft.version, step: 'approve', reason: '' };
    await refused(() => post(`/timetables/${draft.id}/review`, step, assistant), 403);
    await refused(() => publish([draft], '2026-11-22', assistant), 403);
    const morning = { sectionId: 'c8-a', templateId: 'periods-morning-2026', copyFromId: null };
    await refused(() => post('/timetables', morning, assistant), 404);
    await refused(() => get('/timetables/routine-c9-a-1', assistant), 404);
  });

  it('lets a teacher read, and change nothing', async () => {
    const { body } = await get('/timetables/routine-c9-b-2', nasrin);
    expect(body.actions).toEqual([]);
    await refused(() => remove('/timetables/routine-c11-a-1', nasrin), 403);
    await refused(
      () => put('/timetables/routine-c9-b-2', { version: 4, entries: [] }, nasrin),
      403,
    );
  });

  it('keeps the routines of one school away from another', async () => {
    const other = { account: 'usr_farhana', tenant: 'shapla' };
    const answer = await get('/timetables/routine-c9-b-2', other);
    expect(answer.status).toBeGreaterThanOrEqual(401);
    expect((await get('/timetables', admin)).body.pageInfo.total).toBeGreaterThan(5);
    expect(data('shapla').timetables).toEqual([]);
  });
});
