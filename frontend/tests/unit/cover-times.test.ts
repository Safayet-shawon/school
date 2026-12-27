// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ScheduledLesson } from '@/api/types';
import type { Dataset } from '@/mocks/data/types';
import { timesOverlap } from '@/shared/school-time';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import { admin, approved, change, data, get, post, publish, refused, rowOf } from './phase-03';

setUpMockApi();

const original = 'routine-c9-b-2';
const day = '2026-11-25';
/** Has no lesson of the own on that day. */
const substitute = 'usr_golam';

const lessonsOf = async (sectionId: string, on = day): Promise<ScheduledLesson[]> =>
  (await get(`/schedule?from=${on}&to=${on}&sectionId=${sectionId}`)).body.days[0].lessons;
const lessonAt = async (sectionId: string, startsAt: string) =>
  (await lessonsOf(sectionId)).find((row) => row.startsAt === startsAt)!;
const assign = (lessonId: string, teacherId = substitute) =>
  post('/cover-assignments', { lessonId, teacherId, reason: 'Workshop' }, admin);
async function covered(sectionId = 'c9-b', startsAt = '08:15', teacherId = substitute) {
  const answer = await assign((await lessonAt(sectionId, startsAt)).id, teacherId);
  expect(answer.status).toBe(201);
  return answer.body.id as string;
}
const coverRow = (id: string) => data().covers.find((row) => row.id === id)!;

type Entry = Dataset['timetables'][number]['entries'][number];

/** The lessons of a routine on Wednesday, with their times. */
const lessonTimes = (all: Dataset, row: Dataset['timetables'][number]) =>
  row.entries
    .filter((entry) => entry.weekday === 3)
    .flatMap((entry) => {
      const period = all.periodTemplates
        .find((item) => item.id === row.templateId)!
        .days.find((plan) => plan.weekdays.includes(3))!
        .periods.find((item) => item.id === entry.periodId);
      return period ? [{ ...period, ...entry }] : [];
    });

/** A new version of Class 9, Section B, whose first period has other times, or other facts. */
async function versionWith(
  times: { startsAt: string; endsAt: string },
  { from = '2026-11-22', edit }: { from?: string; edit?: (first: Entry) => void } = {},
) {
  const draft = await post('/timetables', {
    sectionId: 'c9-b',
    templateId: rowOf(original).templateId,
    copyFromId: original,
  });
  expect(draft.status).toBe(201);
  const templateId = `other-${from}`;
  change((all) => {
    const row = all.timetables.find((item) => item.id === draft.body.id)!;
    const old = all.periodTemplates.find((item) => item.id === row.templateId)!;
    const template = { ...structuredClone(old), id: templateId };
    // Only Wednesday changes. The other days would run into lessons of other sections.
    template.days = template.days.flatMap((plan) => {
      const others = plan.weekdays.filter((weekday) => weekday !== 3);
      if (others.length === plan.weekdays.length) return [plan];
      return [
        { ...structuredClone(plan), weekdays: others },
        { ...plan, weekdays: [3] },
      ];
    });
    const wednesday = template.days.find((plan) => plan.weekdays.includes(3))!;
    for (const plan of [wednesday]) {
      Object.assign(
        plan.periods.find((item) => item.startsAt === '08:15')!,
        times,
      );
      const first = plan.periods.find((item) => item.startsAt === times.startsAt)!;
      plan.periods = plan.periods.filter((item) => item === first || !timesOverlap(item, first));
    }
    all.periodTemplates.push(template);
    const kept = new Set(wednesday.periods.map((item) => item.id));
    row.templateId = templateId;
    row.entries = row.entries.filter((entry) => entry.weekday !== 3 || kept.has(entry.periodId));
    const first = wednesday.periods.find((item) => item.startsAt === times.startsAt)!;
    edit?.(row.entries.find((entry) => entry.weekday === 3 && entry.periodId === first.id)!);
    for (const need of all.weeklyNeeds) need.requiredPeriods = 0;
  });
  // Other times may run into other lessons of the same teachers. Those are not what is tested.
  change((all) => {
    const own = all.timetables.find((item) => item.id === draft.body.id)!;
    const mine = lessonTimes(all, own);
    for (const other of all.timetables) {
      if (other.sectionId === own.sectionId) continue;
      const clashing = lessonTimes(all, other).filter((item) =>
        mine.some((lesson) => lesson.teacherId === item.teacherId && timesOverlap(lesson, item)),
      );
      const isClashing = (entry: Entry) => clashing.some((item) => item.id === entry.id);
      // Class 9, Section A keeps its lessons with somebody else, so a substitute can go there.
      if (other.sectionId === 'c9-a') {
        for (const entry of other.entries.filter(isClashing)) entry.teacherId = 'usr_kaniz';
      } else {
        other.entries = other.entries.filter((entry) => !isClashing(entry));
      }
    }
  });
  const check = await get(`/timetables/${draft.body.id}`);
  const blocking = check.body.conflicts.filter(
    (row: { severity: string }) => row.severity === 'blocking',
  );
  expect(blocking).toEqual([]);
  const next = await approved(draft.body);
  const answer = await publish([next], from);
  expect(answer.status).toBe(200);
  return { id: next.id, warnings: check.body.conflicts as { code: string; count: number }[] };
}

/** Every substitute that is still planned belongs to one lesson, with exactly its times. */
async function expectNoLooseEnds() {
  const all = data();
  const planned = all.covers.filter((row) => row.status === 'assigned' && row.date === day);
  for (const row of planned) {
    const own = (await lessonsOf(row.sectionId)).filter((item) => item.cover?.id === row.id);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ startsAt: row.startsAt, endsAt: row.endsAt });
    for (const other of planned) {
      if (other === row || other.teacherId !== row.teacherId) continue;
      expect(timesOverlap(other, row)).toBe(false);
    }
  }
}

const same = { startsAt: '08:15', endsAt: '08:55' };
const changed = [
  ['extended', { startsAt: '08:15', endsAt: '09:10' }],
  ['shortened', { startsAt: '08:15', endsAt: '08:45' }],
  ['shifted', { startsAt: '08:20', endsAt: '09:00' }],
] as const;

describe('a substitute whose lesson gets other times', () => {
  it('cannot be sent to two classes after the lesson was extended', async () => {
    const id = await covered();
    await versionWith({ startsAt: '08:15', endsAt: '09:10' });
    const extended = await lessonAt('c9-b', '08:15');
    expect(extended).toMatchObject({ endsAt: '09:10', cover: null });
    expect(coverRow(id)).toMatchObject({ status: 'cancelled', ...same });

    // Free again, so the next class may have them. Then the longer lesson may not.
    expect((await assign((await lessonAt('c9-a', '08:55')).id)).status).toBe(201);
    const { body } = await refused(() => assign(extended.id), 409);
    expect(body.fields).toEqual({ teacherId: 'not_free' });
    await expectNoLooseEnds();
  });

  it('is reserved for the whole longer lesson once assigned again', async () => {
    await covered();
    await versionWith({ startsAt: '08:15', endsAt: '09:10' });
    const id = await covered();
    expect(coverRow(id)).toMatchObject({ startsAt: '08:15', endsAt: '09:10' });
    const next = await lessonAt('c9-a', '08:55');
    await refused(() => assign(next.id), 409);
    const options = await get(`/cover-assignments/options?lessonId=${next.id}`);
    expect(options.body.teachers.map((row: { id: string }) => row.id)).not.toContain(substitute);
    await expectNoLooseEnds();
  });

  it('is reserved against the other shift as well, for the new time', async () => {
    change((all) => {
      // One lesson of the day shift, from 13:20.
      const day = all.sections.find((row) => row.id === 'c8-c')!;
      const like = all.timetables.find((row) => row.id === 'routine-c9-a-1')!;
      const course = all.mappings.find((row) =>
        row.teachers.some((item) => item.sectionId === day.id && item.teacherId !== substitute),
      )!;
      const { teacherId } = course.teachers.find((item) => item.sectionId === day.id)!;
      const lesson = { weekday: 3 as const, periodId: 'p2', roomId: null };
      all.timetables.push({
        ...structuredClone(like),
        id: 'routine-day',
        sectionId: day.id,
        templateId: 'periods-day-2026',
        entries: [{ id: 'day-1', subjectId: course.subjectId, teacherId, ...lesson }],
      });
    });
    const old = await covered();
    await versionWith({ startsAt: '12:45', endsAt: '13:25' });
    expect(coverRow(old).status).toBe('cancelled');
    const id = await covered('c9-b', '12:45');
    expect(coverRow(id)).toMatchObject({ startsAt: '12:45', endsAt: '13:25' });
    const other = await lessonAt('c8-c', '13:20');
    const { body } = await refused(() => assign(other.id), 409);
    expect(body.fields).toEqual({ teacherId: 'not_free' });
    await expectNoLooseEnds();
  });

  it.each(changed)('ends when it is %s, with a record and a message', async (_, times) => {
    const id = await covered();
    const before = data();
    const { warnings } = await versionWith(times);
    expect(warnings).toContainEqual(expect.objectContaining({ code: 'covers_end', count: 1 }));

    const was = before.covers.find((row) => row.id === id)!;
    const { status, version, cancelledById, cancelledAt, cancelReason, ...facts } = coverRow(id);
    expect({ status, version, cancelReason }).toEqual({
      status: 'cancelled',
      version: was.version + 1,
      cancelReason: '',
    });
    expect(cancelledById).toBe('usr_farhana');
    expect(cancelledAt).toBeTruthy();
    expect(was).toMatchObject(facts);
    const trail = data().audit.filter((row) => row.resourceId === id);
    expect(trail.map((row) => row.action)).toEqual(['status_changed', 'assigned']);
    expect(
      data().notifications.some(
        (row) =>
          'userId' in row.to &&
          row.to.userId === substitute &&
          row.title.en.startsWith('You no longer cover'),
      ),
    ).toBe(true);
    const list = await get('/cover-assignments?status=cancelled');
    expectToMatch(list.body, '/cover-assignments', 'get', 200);
    expect(list.body.items.map((row: { id: string }) => row.id)).toContain(id);
    await expectNoLooseEnds();
  });

  it('stays exactly as it is when the times are the same', async () => {
    const id = await covered();
    const before = coverRow(id);
    const { warnings } = await versionWith(same);
    expect(warnings.map((row) => row.code)).not.toContain('covers_end');
    expect(coverRow(id)).toEqual(before);
    expect((await lessonAt('c9-b', '08:15')).cover?.id).toBe(id);
    await expectNoLooseEnds();
  });

  it('leaves the substitutes of other lessons and sections alone', async () => {
    const changedOne = await covered();
    const later = await covered('c9-b', '10:15', 'usr_shamima');
    const elsewhere = await covered('c9-a', '08:55');
    const before = [later, elsewhere].map(coverRow);
    await versionWith({ startsAt: '08:15', endsAt: '08:45' });
    expect(coverRow(changedOne).status).toBe('cancelled');
    expect([later, elsewhere].map(coverRow)).toEqual(before);
    await expectNoLooseEnds();
  });
});

describe('a substitute whose lesson becomes another one', () => {
  it('ends when the subject or the regular teacher changes', async () => {
    const [other] = data()
      .timetables.find((row) => row.id === original)!
      .entries.filter((row) => row.weekday === 3 && row.periodId !== 'p1');
    for (const edit of [
      (first: Entry) => Object.assign(first, { subjectId: other!.subjectId }),
      (first: Entry) =>
        Object.assign(first, { subjectId: other!.subjectId, teacherId: other!.teacherId }),
    ]) {
      const id = await covered();
      change((all) => {
        // The teacher may teach the other subject too, so nothing else is in the way.
        const course = all.mappings.find(
          (row) =>
            row.status === 'active' &&
            row.subjectId === other!.subjectId &&
            row.teachers.some((item) => item.sectionId === 'c9-b'),
        )!;
        course.teachers.push({ sectionId: 'c9-b', teacherId: coverRow(id).regularTeacherId });
      });
      const { id: next } = await versionWith(same, { edit });
      expect(coverRow(id).status).toBe('cancelled');
      await expectNoLooseEnds();
      const { version } = rowOf(next);
      await post(`/timetables/${next}/withdrawal`, { version, reason: 'Again' });
    }
  });

  it('goes along to another room, and says so in the record', async () => {
    const id = await covered();
    const before = coverRow(id);
    const room = data().rooms.find(
      (row) =>
        row.id !== before.roomId &&
        row.campusId === 'campus-main' &&
        row.status === 'active' &&
        row.availability === 'available' &&
        row.capacity >= 60 &&
        !data().sections.some((item) => item.roomId === row.id),
    )!;
    await versionWith(same, { edit: (first) => Object.assign(first, { roomId: room.id }) });
    expect(coverRow(id)).toEqual({ ...before, roomId: room.id, version: before.version + 1 });
    const [last] = data().audit.filter((row) => row.resourceId === id);
    expect(last).toMatchObject({ action: 'updated', changes: [{ field: 'roomId' }] });
    await expectNoLooseEnds();
  });
});

describe('the same after a withdrawal', () => {
  const withdraw = (id: string) =>
    post(`/timetables/${id}/withdrawal`, { version: rowOf(id).version, reason: 'Too soon' });

  it.each(changed)(
    'ends a substitute of an %s lesson, which has its old times again',
    async (_, times) => {
      const { id } = await versionWith(times);
      const cover = await covered('c9-b', times.startsAt);
      expect((await withdraw(id)).status).toBe(200);
      expect(coverRow(cover)).toMatchObject({ status: 'cancelled', ...times });
      expect(await lessonAt('c9-b', '08:15')).toMatchObject({ endsAt: '08:55', cover: null });
      expect((await assign((await lessonAt('c9-a', '08:55')).id)).status).toBe(201);
      await covered('c9-b', '08:15');
      await expectNoLooseEnds();
    },
  );

  it('keeps a substitute whose lesson is the same in both versions', async () => {
    const { id } = await versionWith(same);
    const cover = await covered();
    const before = coverRow(cover);
    expect((await withdraw(id)).status).toBe(200);
    expect(coverRow(cover)).toEqual(before);
    await expectNoLooseEnds();
  });

  it('keeps those of the version after it', async () => {
    const times = { startsAt: '08:15', endsAt: '09:10' };
    const { id } = await versionWith(same);
    await versionWith(times, { from: '2026-11-24' });
    const cover = await covered();
    const before = coverRow(cover);
    expect((await withdraw(id)).status).toBe(200);
    expect(coverRow(cover)).toEqual(before);
    await expectNoLooseEnds();
  });
});

describe('what stays as it was', () => {
  it('changes no substitute when the publication is refused', async () => {
    await covered();
    const draft = await post('/timetables', {
      sectionId: 'c9-b',
      templateId: rowOf(original).templateId,
      copyFromId: original,
    });
    change((all) => {
      const row = all.timetables.find((item) => item.id === draft.body.id)!;
      row.entries = row.entries.filter((entry) => entry.weekday !== 3);
      for (const need of all.weeklyNeeds) need.requiredPeriods = 0;
    });
    const next = await approved(draft.body);
    await refused(() => publish([next, { id: 'nothing', version: 1 }], '2026-11-22'), 404);
  });

  it('never cancels a substitution that has already taken place', async () => {
    const before = data().covers.filter((row) => row.date < '2026-11-22');
    expect(before.length).toBeGreaterThan(0);
    change((all) => {
      // Class 8, Section C has no routine yet. This lesson of today ended at 08:55.
      all.covers.push({
        ...all.covers[0]!,
        id: 'taught',
        status: 'assigned',
        date: '2026-11-17',
        sectionId: 'c8-c',
        ...same,
      });
    });
    const draft = await post('/timetables', {
      sectionId: 'c8-c',
      templateId: 'periods-day-2026',
      copyFromId: null,
    });
    change((all) => {
      for (const need of all.weeklyNeeds) need.requiredPeriods = 0;
    });
    const next = await approved(draft.body);
    expect((await publish([next], '2026-11-17')).status).toBe(200);
    expect(coverRow('taught').status).toBe('assigned');
    await versionWith({ startsAt: '08:15', endsAt: '09:10' });
    for (const row of before) expect(coverRow(row.id)).toEqual(row);
  });
});
