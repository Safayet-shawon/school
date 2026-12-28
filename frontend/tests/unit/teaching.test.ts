// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type {
  Classroom,
  HomeworkFollowUp,
  TeacherClass,
  TeacherTask,
  TeachingDay,
  TeachingSlot,
} from '@/api/types';
import { clock } from '@/mocks/clock';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import {
  admin,
  change,
  data,
  delwar,
  get,
  golam,
  guardian,
  nasrin,
  post,
  put,
  refused,
  student,
} from './phase-03';
import { kaniz, lessonAt, marks, nextLesson, open, sadia, submit, today } from './phase-04';

setUpMockApi();

const s = (key: string) => `std_rajarbag_${key}`;
const day = async (caller = nasrin): Promise<TeachingDay> =>
  (await get('/me/teaching-day', caller)).body;
const kinds = (tasks: TeacherTask[]) => tasks.map((task) => task.kind);
const room = async (id: string, caller = nasrin): Promise<Classroom> =>
  (await get(`/classroom/${id}`, caller)).body;

const record = (more: object = {}) => ({
  version: 0,
  chapterId: 'chapter-mathematics-c9-measures',
  topicIds: ['topic-mathematics-c9-measures-2'],
  taught: 'Volume of a cylinder',
  notes: '',
  completed: true,
  ...more,
});

describe('a teacher’s day', () => {
  it('is the published routine with breaks and free periods', async () => {
    const view = await day();
    expectToMatch(view, '/me/teaching-day', 'get', 200);
    const line = (slot: TeachingSlot) =>
      `${slot.startsAt} ${slot.kind} ${slot.lessons.map((item) => item.lesson.section.id).join()}`;
    expect(view.slots.map(line)).toEqual([
      '08:00 assembly ',
      '08:15 lesson c9-a',
      '08:55 lesson c10-a',
      '09:35 free ',
      '10:15 free ',
      '10:55 break ',
      '11:25 lesson c9-b',
      '12:05 free ',
      '12:45 free ',
    ]);
    expect(view.next).toMatchObject({ mine: true, stage: 'upcoming', preparation: 'none' });
    expect(view.next!.lesson.section.id).toBe('c9-b');
  });

  it('counts what the records really say, and follows every change', async () => {
    const before = await day();
    expect(before.summary).toMatchObject({ lessons: 3, completed: 1, pendingAttendance: 1 });
    expect(kinds(before.tasks)).toEqual([
      'attendance',
      'record',
      'progress',
      'progress',
      'homework',
    ]);
    const id = before.tasks[0]!.targetId;
    const register = await open(id);
    expect((await submit(register, marks(register))).status).toBe(200);
    const saved = await put(
      `/classroom/${id}/record`,
      record({ chapterId: null, topicIds: [] }),
      nasrin,
    );
    expect(saved.status).toBe(200);
    const after = await day();
    expect(after.summary).toMatchObject({ completed: 2, pendingAttendance: 0 });
    expect(kinds(after.tasks)).toEqual(['progress', 'progress', 'homework']);
  });

  it('shows the lesson that is running, then the next school day', async () => {
    clock.now = '2026-11-17T11:40:00+06:00';
    expect((await day()).next).toMatchObject({ stage: 'current' });
    clock.now = '2026-11-17T15:00:00+06:00';
    const evening = await day();
    expect(evening.next!.lesson.date).toBe('2026-11-18');
  });

  it('says so on a closed day and during an examination', async () => {
    clock.now = '2026-11-20T10:00:00+06:00';
    const friday = await day();
    expect(friday).toMatchObject({ open: false, slots: [] });
    clock.now = '2026-11-30T09:00:00+06:00';
    const exam = await day();
    expect(exam.events.length).toBeGreaterThan(0);
    expect(exam.summary.lessons).toBe(0);
    const stages = exam.slots.flatMap((slot) => slot.lessons.map((item) => item.stage));
    expect(new Set(stages)).toEqual(new Set(['paused']));
    expect(exam.tasks.filter((task) => task.date === '2026-11-30')).toEqual([]);
  });

  it('is only for teachers', async () => {
    for (const path of ['/me/teaching-day', '/me/classes', '/me/classes/c9-b']) {
      for (const caller of [student, guardian]) await refused(() => get(path, caller), 403);
    }
  });
});

describe('classes and rosters', () => {
  it('tells a class teacher from a subject teacher', async () => {
    const classes: TeacherClass[] = (await get('/me/classes', nasrin)).body;
    expect(classes.map((row) => [row.section.id, row.classTeacher])).toEqual([
      ['c9-b', true],
      ['c9-a', false],
      ['c10-a', false],
    ]);
    const own = (await get('/me/classes/c9-b', nasrin)).body;
    expectToMatch(own, '/me/classes/{sectionId}', 'get', 200);
    expect(own.summary.tally.percent).toBeGreaterThan(0);
    expect(own.courses.length).toBeGreaterThan(3);
    expect(own.followUp[0]).toMatchObject({ student: { id: s('s133') } });
    expect(own.missing).toHaveLength(1);
    const other = (await get('/me/classes/c9-a', nasrin)).body;
    expect(other).toMatchObject({ classTeacher: false, summary: null, followUp: [], former: [] });
    expect(other.courses.map((row: { subject: { id: string } }) => row.subject.id)).toEqual([
      'mathematics',
    ]);
  });

  it('gives the least a teacher needs about a student', async () => {
    const text = JSON.stringify([
      (await get('/me/classes/c9-b', nasrin)).body,
      (await get('/me/classes/c9-b', golam)).body,
    ]);
    expect(text).not.toMatch(/phone|address|dateOfBirth|guardian|document|application|blood/i);
  });

  it('opens nothing to someone without a part in the section', async () => {
    await refused(() => get('/me/classes/c9-b', delwar), 404);
    await refused(() => get('/me/classes/c8-a', nasrin), 404);
    await refused(() => get('/me/classes/c9-b', { ...nasrin, tenant: 'shapla' }));
  });

  it('follows joining, leaving and an assignment that ended', async () => {
    change((all) => {
      const row = all.enrollments.find(
        (item) => item.studentId === s('s140') && item.sectionId === 'c9-b',
      )!;
      row.endsOn = '2026-11-15';
      row.closedAs = 'ended';
    });
    const view = (await get('/me/classes/c9-b', nasrin)).body;
    expect(view.roster).toHaveLength(10);
    expect(view.former).toEqual([
      { student: expect.objectContaining({ id: s('s140') }), leftOn: '2026-11-15' },
    ]);
    change((all) => {
      for (const row of all.assignments) {
        if (row.memberId === 'mbr_rajarbag_golam' && row.role === 'subject_teacher') {
          row.revokedAt = '2026-11-17T09:00:00+06:00';
        }
      }
    });
    await refused(() => get('/me/classes/c9-b', golam));
  });
});

describe('the classroom', () => {
  it('puts what is known about a lesson together', async () => {
    const view = await room((await nextLesson()).id);
    expect(view).toMatchObject({
      stage: 'upcoming',
      attendance: { state: 'scheduled' },
      previous: { date: '2026-11-16', chapter: { id: 'chapter-mathematics-c9-measures' } },
      plan: null,
      record: null,
      mayRecord: false,
      mayPlan: true,
    });
    expect(view.syllabus!.current!.left.map((topic) => topic.id)).toEqual([
      'topic-mathematics-c9-measures-2',
    ]);
    expect(view.homework.map((row) => row.id)).toEqual(['work-1']);
    // Tomorrow's lesson has a published plan. Nothing is invented where there is none.
    const planned = await room((await lessonAt('2026-11-18', 'c9-b', '08:15')).id);
    expect(planned.plan).toMatchObject({ id: 'plan-1', status: 'published' });
    const bare = await room((await lessonAt(today, 'c10-a', '08:55')).id);
    expect(bare).toMatchObject({ plan: null, record: null, homework: [] });
  });

  it('records what was taught without touching the syllabus', async () => {
    clock.now = '2026-11-17T12:10:00+06:00';
    const { id } = await nextLesson();
    const progress = JSON.stringify(data().progress);
    const saved = await put(`/classroom/${id}/record`, record(), nasrin);
    expect(saved.status).toBe(200);
    expectToMatch(saved.body, '/classroom/{lessonId}/record', 'put', 200);
    expect(saved.body.record).toMatchObject({
      version: 1,
      completed: true,
      topics: [{ id: 'topic-mathematics-c9-measures-2' }],
    });
    expect(JSON.stringify(data().progress)).toBe(progress);
    const { body } = await refused(() => put(`/classroom/${id}/record`, record(), nasrin), 409);
    expect(body.code).toBe('stale_record');
    // The next lesson remembers it.
    const next = await room((await lessonAt('2026-11-18', 'c9-b', '08:15')).id);
    expect(next.previous).toMatchObject({ lessonId: id, taught: 'Volume of a cylinder' });
  });

  it('refuses a record that cannot be right', async () => {
    const { id } = await nextLesson();
    const early = await refused(() => put(`/classroom/${id}/record`, record(), nasrin), 409);
    expect(early.body.fields).toEqual({ session: 'not_begun' });
    clock.now = '2026-11-17T12:10:00+06:00';
    const cases: [object, Record<string, string>][] = [
      [{ chapterId: 'chapter-of-nothing' }, { chapterId: 'unknown' }],
      [{ topicIds: ['topic-mathematics-c9-lines-1'] }, { topicIds: 'unknown' }],
      [{ chapterId: null }, { topicIds: 'unknown' }],
      [{ taught: '  ' }, { taught: 'required' }],
    ];
    for (const [more, fields] of cases) {
      const { body } = await refused(
        () => put(`/classroom/${id}/record`, record(more), nasrin),
        422,
      );
      expect(body.fields).toEqual(fields);
    }
  });

  it('keeps the chapter of the version it was written from', async () => {
    const { id } = await lessonAt('2026-11-16', 'c9-b', '08:55');
    const before = (await room(id)).record!;
    change((all) => {
      const old = all.curriculums.find((row) => row.id === 'syllabus-mathematics-c9-2')!;
      old.status = 'superseded';
      all.curriculums.push({
        ...structuredClone(old),
        id: 'syllabus-mathematics-c9-3',
        revision: 3,
        status: 'approved',
      });
    });
    expect((await room(id)).record).toEqual(before);
    expect((await room(id)).syllabus!.curriculumId).toBe('syllabus-mathematics-c9-3');
  });

  it('is closed to other teachers, families and schools', async () => {
    const { id } = await nextLesson();
    for (const caller of [kaniz, golam, sadia])
      await refused(() => get(`/classroom/${id}`, caller), 404);
    for (const caller of [student, guardian]) {
      await refused(() => get(`/classroom/${id}`, caller), 403);
      await refused(() => put(`/classroom/${id}/record`, record(), caller), 403);
    }
    await refused(() => get(`/classroom/${id}`, { ...nasrin, tenant: 'shapla' }));
    await refused(() => put('/classroom/nothing/record', record(), nasrin), 404);
  });

  it('still opens from a register whose routine is gone', async () => {
    const { id } = await lessonAt(today, 'c9-a', '08:15');
    change((all) => {
      all.timetables = all.timetables.filter((row) => row.sectionId !== 'c9-a');
    });
    expect((await room(id)).lesson).toMatchObject({ id, subject: { id: 'mathematics' } });
  });
});

describe('homework follow-up', () => {
  const path = '/homework/work-3/follow-up';
  const view = async (): Promise<HomeworkFollowUp> => (await get(path, nasrin)).body;
  const input = (now: HomeworkFollowUp, mark: string, more: object = {}) => ({
    version: now.version,
    reviewed: false,
    students: now.students.map(({ student: { id } }) => ({ studentId: id, mark, note: '' })),
    ...more,
  });

  it('keeps assigned, waiting, recorded and reviewed apart', async () => {
    const state = async (id: string) => (await get(`/homework/${id}`, nasrin)).body.followUp;
    expect(await state('work-1')).toMatchObject({ state: 'assigned', overdue: false });
    expect(await state('work-3')).toMatchObject({ state: 'pending', overdue: true, marked: 7 });
    expect(await state('work-2')).toBeNull();
    const recorded = await put(path, input(await view(), 'done'), nasrin);
    expect(recorded.status).toBe(200);
    expectToMatch(recorded.body, '/homework/{homeworkId}/follow-up', 'put', 200);
    expect(await state('work-3')).toMatchObject({ state: 'recorded', done: 10, overdue: false });
    await put(path, input(await view(), 'done', { reviewed: true }), nasrin);
    expect(await state('work-3')).toMatchObject({ state: 'reviewed' });
    const list = (await get('/homework?followUp=reviewed', nasrin)).body.items;
    expect(list.map((row: { id: string }) => row.id)).toEqual(['work-3']);
    await refused(() => get('/homework?followUp=finished', nasrin), 422);
  });

  it('refuses lists that leave someone out, name a stranger or are not finished', async () => {
    const now = await view();
    const full = input(now, 'done');
    const cases: [object, Record<string, string>][] = [
      [{ ...full, students: full.students.slice(1) }, { students: 'left_out' }],
      [
        { ...full, students: [...full.students, full.students[0]] },
        { 'students.10.studentId': 'twice' },
      ],
      [
        { ...full, students: [...full.students, { studentId: s('s131'), mark: 'done', note: '' }] },
        { 'students.10.studentId': 'not_in_section' },
      ],
    ];
    for (const [body, fields] of cases) {
      const answer = await refused(() => put(path, body, nasrin), 422);
      expect(answer.body.fields).toEqual(fields);
    }
    const open = await refused(
      () => put(path, input(now, 'pending', { reviewed: true }), nasrin),
      422,
    );
    expect(Object.values(open.body.fields!)).toEqual(Array(10).fill('pending'));
    await refused(() => put(path, { ...full, version: 7 }, nasrin), 409);
  });

  it('belongs to whoever teaches the subject', async () => {
    await refused(() => get(path, golam), 404);
    for (const caller of [student, guardian]) await refused(() => get(path, caller), 403);
    // Work that is still a draft has nothing to follow up.
    await refused(() => get('/homework/work-2/follow-up', nasrin), 403);
  });
});

it('one correction waits in the inbox of those who decide', async () => {
  const lesson = await lessonAt(today, 'c9-a', 'start_of_day');
  const register = await open(lesson.id);
  const [first] = register.entries;
  const asked = await post(
    `/attendance/sessions/${lesson.id}/corrections`,
    {
      version: register.version,
      reason: 'Was at the gate',
      entries: [
        {
          studentId: first!.student.id,
          status: first!.status === 'absent' ? 'present' : 'absent',
          minutesLate: null,
          leftAt: null,
          note: '',
        },
      ],
    },
    nasrin,
  );
  expect(asked.status).toBe(201);
  const inbox = JSON.stringify((await get('/notifications', admin)).body);
  expect(inbox).toContain('needs a decision');
  expect(JSON.stringify((await get('/notifications', golam)).body)).not.toContain(
    'needs a decision',
  );
});
