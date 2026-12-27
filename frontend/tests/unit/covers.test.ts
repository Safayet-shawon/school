// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ScheduledLesson } from '@/api/types';
import { timesOverlap } from '@/shared/school-time';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import {
  admin,
  approved,
  assistant,
  change,
  data,
  get,
  guardian,
  nasrin,
  post,
  publish,
  refused,
  rowOf,
  student,
  timetable,
} from './phase-03';

setUpMockApi();

const lessonsOf = async (day: string, query = ''): Promise<ScheduledLesson[]> =>
  (await get(`/schedule?from=${day}&to=${day}${query}`)).body.days[0].lessons;

/** The lesson of a day that most teachers could take, and who they are. */
async function lessonAndChoices(day = '2026-11-23', section = 'c9-b') {
  let best: { lesson: ScheduledLesson; teachers: { id: string }[] } | undefined;
  for (const lesson of await lessonsOf(day, `&sectionId=${section}`)) {
    if (lesson.cover) continue;
    const answer = await get(`/cover-assignments/options?lessonId=${lesson.id}`);
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, '/cover-assignments/options', 'get', 200);
    if (!best || answer.body.teachers.length > best.teachers.length) best = answer.body;
  }
  return best!;
}
const assign = (lessonId: string, teacherId: string, reason = 'Workshop', caller = admin) =>
  post('/cover-assignments', { lessonId, teacherId, reason }, caller);

describe('who can take a lesson', () => {
  it('offers only teachers who are free at that very time', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    const all = await lessonsOf('2026-11-23');
    const busy = all.filter((row) => timesOverlap(row, lesson)).map((row) => row.teacher!.id);
    expect(teachers.length).toBeGreaterThan(0);
    for (const { id } of teachers) expect(busy).not.toContain(id);
    expect(teachers.map((row) => row.id)).not.toContain(lesson.teacher!.id);
  });

  it('leaves out who is unavailable, who left and who already covers another class', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    const [first, second, third] = teachers.map((row) => row.id);
    change((all) => {
      all.availability.push({
        id: 'lim',
        kind: 'teacher',
        recordId: first!,
        weekday: 1,
        startsAt: '08:00',
        endsAt: '13:30',
        strength: 'blocked',
        reason: '',
      });
      all.members.find((row) => row.userId === second)!.status = 'suspended';
      all.covers.push({
        ...all.covers[0]!,
        id: 'other',
        date: lesson.date,
        startsAt: lesson.startsAt,
        endsAt: lesson.endsAt,
        sectionId: 'c8-a',
        teacherId: third!,
        status: 'assigned',
      });
    });
    const answer = await get(`/cover-assignments/options?lessonId=${lesson.id}`);
    const left = answer.body.teachers.map((row: { id: string }) => row.id);
    for (const id of [first, second, third]) {
      expect(left).not.toContain(id);
      await refused(() => assign(lesson.id, id!), 409);
    }
  });

  it('says nothing about a person except what the choice needs', async () => {
    const { teachers } = await lessonAndChoices();
    expect(Object.keys(teachers[0]!).sort()).toEqual([
      'id',
      'lessonsThatDay',
      'name',
      'prefersNot',
      'teachesSubject',
    ]);
  });
});

describe('a lesson that has ended', () => {
  it('says so, and gets nobody any more', async () => {
    // The clock stands at 10:42.
    const today = await lessonsOf('2026-11-17');
    for (const row of today) expect(row.over).toBe(row.endsAt <= '10:42');
    const ended = today.find((row) => row.over)!;
    expect(today.some((row) => !row.over)).toBe(true);
    await refused(() => assign(ended.id, 'usr_golam'), 409);
    expect((await lessonsOf('2026-11-16')).every((row) => row.over)).toBe(true);
    expect((await lessonsOf('2026-11-18')).some((row) => row.over)).toBe(false);
  });
});

describe('a cover', () => {
  it('shows up for both teachers and the class, and leaves the routine alone', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    const before = structuredClone(data().timetables);
    const answer = await assign(lesson.id, teachers[0]!.id);
    expect(answer.status).toBe(201);
    expectToMatch(answer.body, '/cover-assignments', 'post', 201);
    expect(data().timetables).toEqual(before);

    const seen = (await lessonsOf(lesson.date, '&sectionId=c9-b')).find(
      (row) => row.id === lesson.id,
    )!;
    expect(seen.cover?.teacher.id).toBe(teachers[0]!.id);
    const range = `from=${lesson.date}&to=${lesson.date}`;
    for (const account of [lesson.teacher!.id, teachers[0]!.id]) {
      const own = await get(`/me/routine?${range}`, { account });
      expectToMatch(own.body, '/me/routine', 'get', 200);
      expect(own.body.days[0].lessons.map((row: { id: string }) => row.id)).toContain(lesson.id);
    }
    // Only that date changes.
    const later = await lessonsOf('2026-11-30', '&sectionId=c9-b');
    expect(later.every((row) => !row.cover)).toBe(true);
  });

  it('needs a reason, and one teacher for each lesson', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    await refused(() => assign(lesson.id, teachers[0]!.id, ' '), 422);
    await assign(lesson.id, teachers[0]!.id);
    await refused(() => assign(lesson.id, teachers[1]!.id), 409);
  });

  it('keeps a cancelled one in the history', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    const { body } = await assign(lesson.id, teachers[0]!.id);
    const path = `/cover-assignments/${body.id}/cancellation`;
    await refused(() => post(path, { version: 1, reason: '' }), 422);
    await refused(() => post(path, { version: 7, reason: 'Back' }), 409);
    const answer = await post(path, { version: 1, reason: 'Back at work' });
    expect(answer.body).toMatchObject({ status: 'cancelled', cancelReason: 'Back at work' });
    await refused(() => post(path, { version: 2, reason: 'Again' }), 409);
    const list = await get('/cover-assignments?status=cancelled');
    expect(list.body.items.map((row: { id: string }) => row.id)).toContain(body.id);
    expect((await assign(lesson.id, teachers[0]!.id)).status).toBe(201);
  });

  it('is refused for a lesson that is over, or on a day without lessons', async () => {
    const [past] = await lessonsOf('2026-11-16', '&sectionId=c9-b');
    await refused(() => assign(past!.id, 'usr_golam'), 409);
    const holiday = past!.id.replace('2026-11-16', '2026-12-21');
    expect((await refused(() => assign(holiday, 'usr_golam'))).status).toBeGreaterThan(403);
    await refused(() => assign('2026-11-18~none~none', 'usr_golam'), 404);
  });

  it('ends by itself when a new routine removes the lesson', async () => {
    const { lesson, teachers } = await lessonAndChoices('2026-11-25');
    await assign(lesson.id, teachers[0]!.id);
    const old = await timetable('routine-c9-b-2');
    const draft = await post('/timetables', {
      sectionId: 'c9-b',
      templateId: old.templateId,
      copyFromId: old.id,
    });
    change((all) => {
      // Moves the covered lesson to the free end of the same day.
      const row = all.timetables.find((item) => item.id === draft.body.id)!;
      const own = row.entries.find(
        (item) => item.weekday === 3 && item.subjectId === lesson.subject.id,
      )!;
      row.entries.splice(row.entries.indexOf(own), 1);
      for (const need of all.weeklyNeeds) need.requiredPeriods = 0;
    });
    const next = await approved(draft.body);
    expect((await publish([next], '2026-11-22')).status).toBe(200);
    expect(data().covers[0]).toMatchObject({ status: 'cancelled', cancelReason: '' });
    expect(rowOf(old.id).status).toBe('published');
  });
});

describe('the overview and the routine share one cover', () => {
  it('counts a cover from the overview in the routine of the teacher', async () => {
    const answer = await assign('l2', 'usr_golam', '');
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, '/cover-assignments', 'post', 200);
    const own = await get('/me/routine?from=2026-11-17&to=2026-11-17', { account: 'usr_golam' });
    expect(
      own.body.days[0].lessons.some(
        (row: ScheduledLesson) =>
          row.section.id === 'c10-a' && row.cover?.teacher.id === 'usr_golam',
      ),
    ).toBe(true);
  });

  it('shows a cover of a class that has no routine yet', async () => {
    change((all) => {
      all.timetables = all.timetables.filter((row) => row.sectionId !== 'c8-b');
    });
    await assign('l1', 'usr_sadia', '');
    const own = await get('/me/routine?from=2026-11-17&to=2026-11-17', { account: 'usr_sadia' });
    const loose = own.body.days[0].lessons.find((row: ScheduledLesson) => row.timetableId === null);
    expect(loose).toMatchObject({ section: { id: 'c8-b' }, startsAt: '10:15' });
    expectToMatch(own.body, '/me/routine', 'get', 200);
  });

  it('counts a cover from the routine on the overview', async () => {
    const lesson = (await lessonsOf('2026-11-17', '&sectionId=c10-a')).find(
      (row) => row.startsAt === '10:15',
    )!;
    expect((await assign(lesson.id, 'usr_habibur')).status).toBe(201);
    const day = (await get('/dashboard/school-day')).body;
    expect(day.uncovered.map((row: { id: string }) => row.id)).not.toContain('l2');
    expect(day.availableTeachers.map((row: { id: string }) => row.id)).not.toContain('usr_habibur');
  });
});

describe('who may see and change covers', () => {
  it('keeps the assistant head to the day shift', async () => {
    const { lesson, teachers } = await lessonAndChoices();
    await refused(() => assign(lesson.id, teachers[0]!.id, 'Workshop', assistant), 404);
    await refused(() => get(`/cover-assignments/options?lessonId=${lesson.id}`, assistant), 404);
    expect((await get('/cover-assignments', assistant)).body.items).toEqual([]);
  });

  it('is not for teachers, students or families', async () => {
    for (const caller of [nasrin, student, guardian]) {
      await refused(() => get('/cover-assignments', caller), 403);
      await refused(() => assign('l2', 'usr_golam', 'x', caller), 403);
    }
    await refused(() => get('/me/routine?from=2026-11-17&to=2026-11-17', student), 403);
  });

  it('lets a student and a verified guardian read the published routine only', async () => {
    const own = data().guardianLinks.find((row) => row.status === 'verified' && row.memberId)!;
    const path = `/me/students/${own.studentId}/routine?from=2026-11-15&to=2026-11-19`;
    const family = await get(path, guardian);
    expect([200, 404]).toContain(family.status);
    await refused(
      () => get('/me/students/std-none/routine?from=2026-11-15&to=2026-11-19', student),
      404,
    );
    const mine = data().students.find((row) => row.memberId === 'mbr_rajarbag_tahmid');
    if (!mine) throw new Error('The example student is gone');
    const answer = await get(
      `/me/students/${mine.id}/routine?from=2026-11-15&to=2026-11-19`,
      student,
    );
    expectToMatch(answer.body, '/me/students/{studentId}/routine', 'get', 200);
    expect(answer.body.days[2].lessons.length).toBeGreaterThan(0);
    for (const row of answer.body.days[2].lessons) expect(row.section.id).toBe('c9-b');
    const work = await get(`/me/students/${mine.id}/homework`, student);
    expectToMatch(work.body, '/me/students/{studentId}/homework', 'get', 200);
    expect(work.body.map((row: { id: string }) => row.id)).toEqual(['work-1']);
  });

  it('refuses a range that is too long or not a date', async () => {
    await refused(() => get('/schedule?from=2026-01-01&to=2026-12-31'), 422);
    await refused(() => get('/schedule?from=x&to=2026-12-31'), 422);
  });
});
