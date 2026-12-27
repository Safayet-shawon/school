// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ScheduledLesson, Timetable } from '@/api/types';
import { stateOf } from '@/mocks/data/schedule';
import type { Dataset } from '@/mocks/data/types';
import { addDays, daysBetween, timesOverlap, weekdayOf } from '@/shared/school-time';
import { expectProblem, expectToMatch } from './contract-check';
import { call, setUpMockApi } from './mock-api';
import {
  admin,
  approved,
  assistant,
  change,
  data,
  draftFor,
  filled,
  get,
  guardian,
  nasrin,
  post,
  principal,
  publish,
  refused,
  rowOf,
  student,
} from './phase-03';

setUpMockApi();

const original = 'routine-c9-b-2';

/** Publishes a copy of the running routine of Class 9, Section B, from a date. */
async function versionFrom(day: string) {
  const draft = await post('/timetables', {
    sectionId: 'c9-b',
    templateId: rowOf(original).templateId,
    copyFromId: original,
  });
  expect(draft.status).toBe(201);
  const next = await approved(draft.body);
  expect((await publish([next], day)).status).toBe(200);
  return next.id;
}

const withdraw = (id: string, more: { version?: number; reason?: string } = {}, caller = admin) =>
  post(
    `/timetables/${id}/withdrawal`,
    { version: rowOf(id).version, reason: 'Not needed', ...more },
    caller,
  );

const routinesOn = async (day: string, sectionId = 'c9-b') => {
  const { body } = await get(`/schedule?from=${day}&to=${day}&sectionId=${sectionId}`);
  return [...new Set(body.days[0].lessons.map((row: ScheduledLesson) => row.timetableId))];
};

/** The dates on which any section has more than one routine, or a routine ends before it begins. */
function overlaps(all: Dataset = data()) {
  const wrong: string[] = [];
  for (const { id } of all.sections) {
    const rows = all.timetables.filter((row) => row.sectionId === id && row.status === 'published');
    for (const day of daysBetween('2026-11-17', '2026-12-31')) {
      if (rows.filter((row) => stateOf(all, row, day) === 'running').length > 1) {
        wrong.push(`${id} ${day}`);
      }
    }
    for (const row of rows) {
      if (row.effectiveTo && row.effectiveFrom && row.effectiveTo < row.effectiveFrom) {
        wrong.push(`${row.id} ends before it begins`);
      }
    }
  }
  return wrong;
}

describe('withdrawing one of several versions', () => {
  it('lets the one before go on only until the next one begins', async () => {
    const middle = await versionFrom('2026-11-22');
    const last = await versionFrom('2026-11-25');
    expect((await withdraw(middle)).status).toBe(200);

    expect(rowOf(original).effectiveTo).toBe('2026-11-24');
    expect(await routinesOn('2026-11-22')).toEqual([original]);
    expect(await routinesOn('2026-11-24')).toEqual([original]);
    expect(await routinesOn('2026-11-25')).toEqual([last]);
    expect(overlaps()).toEqual([]);
  });

  it('keeps the withdrawn version and writes down what happened to both', async () => {
    const middle = await versionFrom('2026-11-22');
    const last = await versionFrom('2026-11-25');
    const before = data();
    await withdraw(middle, { reason: 'Too soon' });
    const kept = rowOf(middle);
    const was = before.timetables.find((row) => row.id === middle)!;
    expect(kept).toMatchObject({
      status: 'withdrawn',
      effectiveFrom: was.effectiveFrom,
      effectiveTo: was.effectiveTo,
      entries: was.entries,
    });
    expect(kept.events.slice(0, -1)).toEqual(was.events);
    expect(kept.events.at(-1)).toMatchObject({ action: 'withdrawn', reason: 'Too soon' });
    expect(rowOf(original).events.at(-1)).toMatchObject({ action: 'continued' });
    expect(rowOf(last)).toEqual(before.timetables.find((row) => row.id === last));
    expect(data().audit).toHaveLength(before.audit.length + 1);
    expect(data().audit.slice(1)).toEqual(before.audit);
    expect(data().audit[0]).toMatchObject({ action: 'revoked', resourceId: middle });
  });

  it('takes back the last one, and the one in the middle has no end again', async () => {
    const middle = await versionFrom('2026-11-22');
    const last = await versionFrom('2026-11-25');
    await withdraw(last);
    expect(rowOf(middle).effectiveTo).toBeNull();
    expect(rowOf(original).effectiveTo).toBe('2026-11-21');
    expect(await routinesOn('2026-11-25')).toEqual([middle]);
    expect(overlaps()).toEqual([]);
  });

  it.each([[[0, 1, 2]], [[2, 1, 0]], [[1, 0, 2]], [[1, 2, 0]]])(
    'ends in the same place whatever the order: %j',
    async (order) => {
      const ids = [
        await versionFrom('2026-11-22'),
        await versionFrom('2026-11-25'),
        await versionFrom('2026-11-29'),
      ];
      for (const index of order) {
        expect((await withdraw(ids[index]!)).status).toBe(200);
        expect(overlaps()).toEqual([]);
        const upcoming = ids.map(rowOf).filter((row) => row.status === 'published');
        const next = upcoming.map((row) => row.effectiveFrom!).sort()[0];
        expect(rowOf(original).effectiveTo).toBe(next ? addDays(next, -1) : null);
      }
    },
  );

  it('leaves the days free that had no routine before the first one', async () => {
    const first = await approved(await filled(await draftFor('c8-c', 'periods-day-2026')));
    await publish([first], '2026-11-22');
    const copy = await post('/timetables', {
      sectionId: 'c8-c',
      templateId: first.templateId,
      copyFromId: first.id,
    });
    const second = await approved(copy.body);
    expect((await publish([second], '2026-11-25')).status).toBe(200);
    // A substitute in the days that become free, and one in the version that stays.
    const { cover: ended } = await coverOn('2026-11-23', 'c8-c');
    const { cover: kept } = await coverOn('2026-12-14', 'c8-c');

    expect((await withdraw(first.id)).status).toBe(200);
    expect(await routinesOn('2026-11-24', 'c8-c')).toEqual([]);
    expect(await routinesOn('2026-11-25', 'c8-c')).toEqual([second.id]);
    expect(rowOf(second.id)).toMatchObject({ effectiveFrom: '2026-11-25', effectiveTo: null });
    expect(coverRow(ended).status).toBe('cancelled');
    expect(coverRow(kept).status).toBe('assigned');
  });

  it('never moves a day that has already been taught', async () => {
    const past = ['2026-03-02', '2026-11-16', '2026-11-17'];
    const before = await Promise.all(past.map((day) => get(`/schedule?from=${day}&to=${day}`)));
    const middle = await versionFrom('2026-11-22');
    await versionFrom('2026-11-25');
    await withdraw(middle);
    const after = await Promise.all(past.map((day) => get(`/schedule?from=${day}&to=${day}`)));
    expect(after).toEqual(before);
    expect(rowOf('routine-c9-b-1').effectiveTo).not.toBeNull();
  });

  it('refuses one that has started, an old version of it, and one already withdrawn', async () => {
    const middle = await versionFrom('2026-11-22');
    await versionFrom('2026-11-25');
    await refused(() => withdraw(original), 409);
    await refused(() => withdraw('routine-c9-b-1'), 409);
    await refused(() => withdraw(middle, { version: rowOf(middle).version - 1 }), 409);
    await refused(() => withdraw(middle, { reason: '  ' }), 422);
    await withdraw(middle);
    await refused(() => withdraw(middle), 409);
  });
});

const lessonsOf = async (day: string, sectionId: string, caller = admin) =>
  (await get(`/schedule?from=${day}&to=${day}&sectionId=${sectionId}`, caller)).body.days[0]
    .lessons as ScheduledLesson[];

interface Choice {
  id: string;
  teachesSubject: boolean;
  lessonsThatDay: number;
}
const choicesFor = async (lessonId: string, caller = admin): Promise<Choice[]> => {
  const answer = await get(`/cover-assignments/options?lessonId=${lessonId}`, caller);
  expect(answer.status).toBe(200);
  expectToMatch(answer.body, '/cover-assignments/options', 'get', 200);
  return answer.body.teachers;
};
const assign = (lessonId: string, teacherId: string, caller = admin) =>
  post('/cover-assignments', { lessonId, teacherId, reason: 'Workshop' }, caller);
/** Sends a substitute to the first lesson of a day that somebody is free for. */
async function coverOn(day: string, sectionId: string) {
  for (const lesson of await lessonsOf(day, sectionId)) {
    const [teacher] = await choicesFor(lesson.id);
    if (!teacher) continue;
    const answer = await assign(lesson.id, teacher.id);
    expect(answer.status).toBe(201);
    return { lesson, cover: answer.body.id as string };
  }
  throw new Error('Nobody is free on that day');
}
const coverRow = (id: string) => data().covers.find((row) => row.id === id)!;

describe('what the version that goes on may run into', () => {
  /**
   * Gives the teacher or the room of one lesson of the original to Class 9, Section A, at the same
   * time, in a version of its own that is in force between two dates.
   */
  function taken(
    what: 'teacherId' | 'roomId',
    { from, to, weekday }: { from: string; to: string | null; weekday: number },
  ) {
    change((all) => {
      const own = all.timetables.find((row) => row.id === original)!;
      const lesson = own.entries.find((row) => row.weekday === weekday)!;
      const other = all.timetables.find((row) => row.id === 'routine-c9-a-1')!;
      all.timetables.push({
        ...structuredClone(other),
        id: 'other',
        sectionId: 'c8-a',
        templateId: own.templateId,
        status: 'published',
        effectiveFrom: from,
        effectiveTo: to,
        entries: [{ ...lesson, id: 'taken', teacherId: null, roomId: null, [what]: lesson[what] }],
      });
    });
  }

  /** The original ends on the 21st, and the two versions after it have no lessons in the way. */
  async function versions() {
    const middle = await versionFrom('2026-11-22');
    await versionFrom('2026-11-25');
    change((all) => {
      all.timetables = all.timetables.filter(
        (row) => row.sectionId !== 'c8-a' || row.status !== 'published',
      );
    });
    return middle;
  }

  it.each(['teacherId', 'roomId'] as const)(
    'refuses when the %s is taken in those days, and changes nothing',
    async (what) => {
      const middle = await versions();
      taken(what, { from: '2026-11-22', to: '2026-11-24', weekday: weekdayOf('2026-11-24') });
      const { body } = await refused(() => withdraw(middle), 409);
      expect(body).toMatchObject({ code: 'schedule_conflict', fields: { count: '1' } });
      expect(rowOf(middle).status).toBe('published');
    },
  );

  it('does not mind what begins on the day the next version takes over', async () => {
    const middle = await versions();
    taken('teacherId', { from: '2026-11-25', to: null, weekday: weekdayOf('2026-11-24') });
    expect((await withdraw(middle)).status).toBe(200);
  });

  it('does not mind a weekday that those days do not have', async () => {
    const middle = await versions();
    // Sunday to Tuesday, and the other lesson is on a Thursday.
    taken('teacherId', { from: '2026-11-22', to: null, weekday: weekdayOf('2026-11-26') });
    expect((await withdraw(middle)).status).toBe(200);
  });

  it.each([
    ['2026-11-24', 409],
    ['2026-12-01', 200],
  ])('looks at substitutes only while it goes on: %s', async (day, status) => {
    const middle = await versions();
    change((all) => {
      const own = all.timetables.find((row) => row.id === original)!;
      const lesson = own.entries.find((row) => row.weekday === weekdayOf(day))!;
      const period = all.periodTemplates
        .find((row) => row.id === own.templateId)!
        .days.find((row) => row.weekdays.includes(lesson.weekday))!
        .periods.find((row) => row.id === lesson.periodId)!;
      all.covers.push({
        ...all.covers[0]!,
        id: 'elsewhere',
        status: 'assigned',
        date: day,
        sectionId: 'c8-c',
        startsAt: period.startsAt,
        endsAt: period.endsAt,
        teacherId: lesson.teacherId!,
        regularTeacherId: 'usr_lutfor',
      });
    });
    if (status === 409) await refused(() => withdraw(middle), 409);
    else expect((await withdraw(middle)).status).toBe(200);
  });

  it('keeps the substitutes of the version after it', async () => {
    const middle = await versionFrom('2026-11-22');
    const last = await versionFrom('2026-11-25');
    // The last version has a teacher that the original does not have in that place.
    const { lesson, cover: id } = await coverOn('2026-12-14', 'c9-b');
    change((all) => {
      const own = all.timetables.find((row) => row.id === original)!;
      const entry = all.timetables
        .find((row) => row.id === last)!
        .entries.find((row) => lesson.id.endsWith(row.id))!;
      own.entries = own.entries.filter(
        (row) => row.weekday !== entry.weekday || row.periodId !== entry.periodId,
      );
    });
    expect((await withdraw(middle)).status).toBe(200);
    expect(coverRow(id).status).toBe('assigned');
  });
});

describe('publishing many at once', () => {
  /** Reviewed drafts without lessons, each for a section of its own, in a school that needs none. */
  function drafts(count: number) {
    change((all) => {
      const section = all.sections.find((row) => row.id === 'c8-c')!;
      const draft = all.timetables.find((row) => row.status === 'draft')!;
      for (let index = 0; index < count; index += 1) {
        all.sections.push({ ...section, id: `extra-${index}`, code: `X${index}` });
        all.timetables.push({
          ...draft,
          id: `bulk-${index}`,
          version: 1,
          status: 'reviewed',
          sectionId: `extra-${index}`,
          templateId: 'periods-day-2026',
          entries: [],
          events: [],
        });
      }
      for (const need of all.weeklyNeeds) need.requiredPeriods = 0;
    });
    return Array.from({ length: count }, (_, index) => ({ id: `bulk-${index}`, version: 1 }));
  }
  const send = (body: unknown, caller = admin) =>
    post('/timetables/publications', body, caller) as Promise<{ status: number; body: unknown }>;
  const from = { effectiveFrom: '2026-11-22', note: '' };

  it('publishes as many as the contract allows', async () => {
    const answer = await publish(drafts(60), '2026-11-22');
    expect(answer.status).toBe(200);
    expect(answer.body).toHaveLength(60);
    expectToMatch(answer.body, '/timetables/publications', 'post', 200);
  });

  it('refuses 61 before anything else, whether the last one exists or not', async () => {
    const items = drafts(61);
    for (const last of [items[60]!, { id: 'nothing', version: 1 }]) {
      const answer = await refused(() => publish([...items.slice(0, 60), last], '2026-11-22'), 422);
      expectProblem(answer.body);
      expect(answer.body).toMatchObject({
        code: 'validation_failed',
        fields: { items: 'too_many_routines' },
      });
    }
  });

  it('refuses the whole request when the last one is unknown, stale or twice in it', async () => {
    const items = drafts(4);
    const good = items.slice(0, 3);
    await refused(() => publish([...good, { id: 'nothing', version: 1 }], '2026-11-22'), 404);
    await refused(() => publish([...good, { ...items[3]!, version: 9 }], '2026-11-22'), 409);
    await refused(() => publish([...good, good[0]!], '2026-11-22'), 409);
  });

  it.each([
    ['no list', { ...from }],
    ['an empty list', { ...from, items: [] }],
    ['something else than a list', { ...from, items: { id: 'bulk-0', version: 1 } }],
    ['nothing in the list', { ...from, items: [null] }],
    ['an ID in place of a record', { ...from, items: ['bulk-0'] }],
    ['no version', { ...from, items: [{ id: 'bulk-0' }] }],
    ['a version as text', { ...from, items: [{ id: 'bulk-0', version: '1' }] }],
    ['a number as an ID', { ...from, items: [{ id: 0, version: 1 }] }],
    ['no date', { items: [{ id: 'bulk-0', version: 1 }], note: '' }],
    ['no real date', { ...from, effectiveFrom: '2026-02-31', items: [{ id: 'x', version: 1 }] }],
    ['a note that is too long', { ...from, note: 'x'.repeat(501), items: [] }],
    ['a note that is not text', { ...from, note: 5, items: [{ id: 'bulk-0', version: 1 }] }],
    ['no object', null],
    ['a list alone', [{ id: 'bulk-0', version: 1 }]],
  ])('refuses %s', async (_, body) => {
    drafts(1);
    const answer = await refused(() => send(body), 422);
    expectProblem(answer.body);
    expect(answer.body.code).toBe('validation_failed');
  });

  it('refuses a body that is not JSON', async () => {
    drafts(1);
    const answer = await refused(
      () => call('/timetables/publications', admin, { method: 'POST', body: '{"items": [' }),
      422,
    );
    expectProblem(answer.body);
  });

  it('changes no substitute, notification or record when the last one is refused', async () => {
    const { cover } = await coverOn('2026-11-25', 'c9-b');
    const draft = await post('/timetables', {
      sectionId: 'c9-b',
      templateId: rowOf(original).templateId,
      copyFromId: original,
    });
    const items = drafts(2);
    change((all) => {
      const row = all.timetables.find((item) => item.id === draft.body.id)!;
      row.entries = row.entries.filter((entry) => entry.weekday !== weekdayOf('2026-11-25'));
    });
    const next = await approved(draft.body);
    // This publication would end the substitute.
    await refused(() => publish([next, { ...items[0]!, version: 7 }], '2026-11-22'), 409);
    expect(coverRow(cover).status).toBe('assigned');
    expect((await publish([next, items[0]!], '2026-11-22')).status).toBe(200);
    expect(coverRow(cover).status).toBe('cancelled');
  });

  it('needs the permission, and the school the routine belongs to', async () => {
    const items = drafts(1);
    for (const caller of [assistant, nasrin, student, guardian]) {
      await refused(() => publish(items, '2026-11-22', caller), 403);
    }
    const elsewhere = { account: 'usr_farhana', tenant: 'shapla' };
    const answer = await refused(() => publish(items, '2026-11-22', elsewhere));
    expect([401, 403, 404]).toContain(answer.status);
    expect((await publish(items, '2026-11-22', principal)).status).toBe(200);
  });
});

describe('substitutes and the part of the school someone manages', () => {
  const day = '2026-11-23';
  const shiftOf = (sectionId: string) =>
    data().sections.find((row) => row.id === sectionId)!.shiftId;

  /** A day-shift lesson, and somebody free for it whose own lessons that day are all in the morning. */
  async function morningTeacher() {
    const draft = await approved(await filled(await draftFor('c8-c', 'periods-day-2026')));
    expect((await publish([draft], '2026-11-22')).status).toBe(200);
    const { body } = await get(`/schedule?from=${day}&to=${day}`);
    const all: ScheduledLesson[] = body.days[0].lessons;
    const inShift = (id: string, shift: string) =>
      all.filter((row) => row.teacher?.id === id && row.shiftId === shift).length;
    // One that meets the morning shift, so that the same person could be asked for twice.
    const meeting = all.filter(
      (row) =>
        row.shiftId === 'day' &&
        all.some((item) => item.shiftId === 'morning' && timesOverlap(item, row)),
    );
    for (const lesson of meeting) {
      for (const { id } of await choicesFor(lesson.id)) {
        const morning = inShift(id, 'morning');
        if (morning >= 3 && inShift(id, 'day') === 0) return { lesson, id, morning, all };
      }
    }
    throw new Error('The example data has no such teacher');
  }
  const pick = (list: Choice[], id: string) => list.find((row) => row.id === id)!;

  it('counts only lessons the caller may see', async () => {
    const { lesson, id, morning } = await morningTeacher();
    expect(pick(await choicesFor(lesson.id, assistant), id).lessonsThatDay).toBe(0);
    for (const caller of [admin, principal]) {
      expect(pick(await choicesFor(lesson.id, caller), id).lessonsThatDay).toBe(morning);
    }
  });

  it('counts what the caller sees in the schedule, for every teacher', async () => {
    const { lesson } = await morningTeacher();
    const { body } = await get(`/schedule?from=${day}&to=${day}`, assistant);
    const seen: ScheduledLesson[] = body.days[0].lessons;
    for (const row of await choicesFor(lesson.id, assistant)) {
      expect(row.lessonsThatDay).toBe(seen.filter((item) => item.teacher?.id === row.id).length);
    }
  });

  it('does not count a hidden substitution, or say what someone teaches elsewhere', async () => {
    const { lesson, id } = await morningTeacher();
    change((all) => {
      const course = all.mappings.find(
        (row) => row.status === 'active' && row.subjectId === lesson.subject.id,
      )!;
      // Teaches the subject, but only in a section of the morning.
      for (const row of all.mappings) {
        row.teachers = row.teachers.filter((item) => item.teacherId !== id);
      }
      course.teachers.push({ sectionId: 'c8-a', teacherId: id });
      all.covers.push({
        ...all.covers[0]!,
        id: 'hidden',
        status: 'assigned',
        date: day,
        sectionId: 'c8-a',
        startsAt: '07:00',
        endsAt: '07:20',
        teacherId: id,
      });
    });
    expect(shiftOf('c8-a')).toBe('morning');
    const limited = pick(await choicesFor(lesson.id, assistant), id);
    expect(limited).toMatchObject({ teachesSubject: false, lessonsThatDay: 0 });
    const whole = pick(await choicesFor(lesson.id), id);
    expect(whole.teachesSubject).toBe(true);
    expect(whole.lessonsThatDay).toBeGreaterThan(1);
  });

  it('does not give the hidden figures away by the order', async () => {
    const { lesson } = await morningTeacher();
    const list = await get(`/cover-assignments/options?lessonId=${lesson.id}`, assistant);
    const rows = list.body.teachers as (Choice & { prefersNot: boolean; name: { en: string } })[];
    const sorted = [...rows].sort(
      (a, b) =>
        Number(b.teachesSubject) - Number(a.teachesSubject) ||
        Number(a.prefersNot) - Number(b.prefersNot) ||
        a.lessonsThatDay - b.lessonsThatDay ||
        a.name.en.localeCompare(b.name.en),
    );
    expect(rows.map((row) => row.id)).toEqual(sorted.map((row) => row.id));
  });

  it('still never sends someone who is busy in the other shift', async () => {
    const { all } = await morningTeacher();
    const clash = all
      .filter((row) => row.shiftId === 'day' && !row.cover)
      .flatMap((lesson) =>
        all
          .filter(
            (row) =>
              row.shiftId === 'morning' &&
              row.teacher!.id !== lesson.teacher!.id &&
              timesOverlap(row, lesson),
          )
          .map((row) => ({ lesson, id: row.teacher!.id })),
      )[0]!;
    expect((await choicesFor(clash.lesson.id, assistant)).map((row) => row.id)).not.toContain(
      clash.id,
    );
    const { body } = await refused(() => assign(clash.lesson.id, clash.id, assistant), 409);
    expect(body).toMatchObject({ fields: { teacherId: 'not_free' } });
    expect(JSON.stringify(body)).not.toMatch(/morning|c\d+-[a-z]/);
  });

  it('still never sends someone to two classes at once', async () => {
    const { lesson, id, all } = await morningTeacher();
    expect((await assign(lesson.id, id, assistant)).status).toBe(201);
    const same = all.find(
      (row) =>
        row.shiftId === 'morning' &&
        !row.cover &&
        row.teacher!.id !== id &&
        timesOverlap(row, lesson),
    )!;
    await refused(() => assign(same.id, id, assistant), 404);
    const { body } = await refused(() => assign(same.id, id), 409);
    expect(body.fields).toEqual({ teacherId: 'not_free' });
    await refused(() => assign(lesson.id, id), 409);
  });

  it('answers students, guardians, teachers and other schools with nothing', async () => {
    const { lesson } = await morningTeacher();
    const path = `/cover-assignments/options?lessonId=${lesson.id}`;
    for (const caller of [student, guardian, nasrin]) {
      const { body } = await refused(() => get(path, caller), 403);
      expect(Object.keys(body).sort()).toEqual(['code', 'status', 'title']);
    }
    for (const tenant of ['shapla', 'meghna']) {
      for (const account of ['usr_farhana', 'usr_lutfor']) {
        const { status } = await refused(() => get(path, { account, tenant }));
        expect([401, 403, 404]).toContain(status);
      }
    }
  });

  it('does not count hidden substitutions in a conflict', async () => {
    const draft: Timetable = await filled(
      await draftFor('c8-c', 'periods-day-2026', assistant),
      assistant,
    );
    const entry = draft.entries[0]!;
    const period = draft.template.days
      .find((row) => row.weekdays.includes(entry.weekday))!
      .periods.find((row) => row.id === entry.periodId)!;
    change((all) => {
      const dates = daysBetween('2026-11-18', '2026-12-10').filter(
        (date) => weekdayOf(date) === entry.weekday,
      );
      for (const date of dates) {
        all.covers.push({
          ...all.covers[0]!,
          id: `hidden-${date}`,
          status: 'assigned',
          date,
          sectionId: 'c8-a',
          startsAt: period.startsAt,
          endsAt: period.endsAt,
          teacherId: entry.teacherId!,
        });
      }
    });
    const find = async (caller = admin) =>
      (await get(`/timetables/${draft.id}`, caller)).body.conflicts.find(
        (row: { code: string }) => row.code === 'cover_overlap',
      );
    expect((await find()).count).toBeGreaterThan(1);
    expect(await find(assistant)).toMatchObject({ severity: 'blocking', count: null });
  });

  it('names taken times of the other shift only where they matter', async () => {
    const draft = await draftFor('c8-c', 'periods-day-2026', assistant);
    const shift = data().shifts.find((row) => row.id === 'day')!;
    const { body } = await get(`/timetables/${draft.id}/occupancy`, assistant);
    expect(body.length).toBeGreaterThan(0);
    for (const row of body) expect(timesOverlap(row, shift)).toBe(true);
  });
});
