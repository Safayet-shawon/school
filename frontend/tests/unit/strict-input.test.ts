// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { Curriculum, PeriodTemplateInput, SyllabusChapter } from '@/api/types';
import { shapes } from '@/mocks/rules/planning-shapes';
import { record } from '@/mocks/rules/shape';
import { limits } from '@/shared/academic-planning/limits';
import { call, setUpMockApi } from './mock-api';
import { admin, data, delwar, get, nasrin, post, put, refused, student } from './phase-03';
import { saved } from './phase-02';
import { variantsOf } from './request-shapes';

setUpMockApi();

const both = (text: string) => ({ en: text, bn: text });
const period = (index = 0) => {
  const clock = (minutes: number) =>
    `${String(8 + Math.floor((15 + minutes) / 60)).padStart(2, '0')}:${String((15 + minutes) % 60).padStart(2, '0')}`;
  const lesson = index < 20;
  return {
    id: `p${index}`,
    kind: lesson ? 'lesson' : 'break',
    number: lesson ? index + 1 : null,
    name: both(`Part ${index}`),
    startsAt: clock(index * 5),
    endsAt: clock(index * 5 + 5),
  };
};
const template = (periods = 1) =>
  ({
    name: both('Strict'),
    yearId: 'year-2027',
    shiftId: 'morning',
    campusId: null,
    days: [{ weekdays: [1], periods: Array.from({ length: periods }, (_, at) => period(at)) }],
  }) as PeriodTemplateInput;
const chapter = {
  id: '',
  termId: 'term-2026-3',
  title: both('Coordinates'),
  objectives: 'Read a point on a grid',
  topics: [{ id: '', title: both('Axes') }],
  plannedLessons: 6,
  targetDate: '2026-11-26',
};
const entry = {
  id: 'new-1',
  weekday: 1,
  periodId: 'p1',
  subjectId: 'mathematics',
  teacherId: null,
  roomId: null,
};
const plan = {
  title: 'Plan',
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  teacherId: 'usr_nasrin',
  date: '2026-11-18',
  lessonId: null,
  chapterId: null,
  topicIds: ['topic-1'],
  objectives: 'Aim',
  activities: '',
  materials: '',
  durationMinutes: 40,
  notes: '',
};
const homework = {
  kind: 'homework',
  title: 'Work',
  instructions: 'Do it',
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  teacherId: 'usr_nasrin',
  lessonPlanId: null,
  chapterId: null,
  assignedOn: '2026-11-18',
  dueOn: '2026-11-19',
  files: [{ name: 'a.pdf', contentType: 'application/pdf', size: 1000 }],
};
const change = { status: 'archived', version: 1, reason: 'Because' };
const reason = { version: 1, reason: 'Because' };
const board = { timetableId: 'x', templateId: 'x', entries: [entry] };
const settings = {
  version: 1,
  requireReview: true,
  separateReviewer: true,
  maxLessonsPerDay: 6,
  maxLessonsInRow: 4,
  maxLessonsPerWeek: 30,
  examinationsPauseLessons: true,
};

type Shape = keyof typeof shapes;
/** Every change Phase 03 offers, with a request that has the right shape. */
const changes: [method: string, path: string, shape: Shape, body: object][] = [
  ['post', '/period-templates', 'template', template()],
  ['put', '/period-templates/{templateId}', 'templateUpdate', { ...template(), version: 1 }],
  ['post', '/period-templates/{templateId}/status', 'templateStatus', change],
  ['put', '/scheduling-settings', 'settings', settings],
  [
    'put',
    '/weekly-needs/{mappingId}',
    'weeklyNeed',
    { version: 1, requiredPeriods: 4, recommendedPeriods: 5 },
  ],
  [
    'post',
    '/availability',
    'availability',
    {
      kind: 'teacher',
      recordId: 'usr_nasrin',
      weekday: 1,
      startsAt: '08:15',
      endsAt: '09:00',
      strength: 'avoid',
      reason: '',
    },
  ],
  ['post', '/curriculums', 'curriculum', { yearId: 'a', classId: 'b', subjectId: 'c' }],
  ['put', '/curriculums/{curriculumId}', 'curriculumUpdate', { version: 1, chapters: [chapter] }],
  ['post', '/curriculums/{curriculumId}/approval', 'approval', { version: 1, note: '' }],
  [
    'post',
    '/curriculums/{curriculumId}/progress',
    'progress',
    {
      sectionId: 'c9-b',
      chapterId: 'x',
      version: 1,
      status: 'in_progress',
      topicIds: ['topic-1'],
      lessonsTaught: 1,
      note: '',
    },
  ],
  ['post', '/timetables', 'timetable', { sectionId: 'c9-b', templateId: 'x', copyFromId: null }],
  [
    'put',
    '/timetables/{timetableId}',
    'timetableUpdate',
    { version: 1, templateId: 'x', entries: [entry] },
  ],
  ['post', '/timetables/check', 'timetableCheck', { ...board, effectiveFrom: '2026-11-18' }],
  [
    'post',
    '/timetables/suggestions',
    'suggestions',
    { ...board, slot: { weekday: 1, periodId: 'p1' } },
  ],
  ['post', '/timetables/{timetableId}/review', 'review', { ...reason, step: 'approve' }],
  ['post', '/timetables/{timetableId}/withdrawal', 'withdrawal', reason],
  ['post', '/cover-assignments', 'cover', { lessonId: 'x', teacherId: 'y', reason: 'Ill' }],
  ['post', '/cover-assignments/{coverId}/cancellation', 'coverCancellation', reason],
  ['post', '/lesson-plans', 'lessonPlan', plan],
  ['put', '/lesson-plans/{planId}', 'lessonPlanUpdate', { ...plan, version: 1 }],
  ['post', '/lesson-plans/{planId}/status', 'planStatus', change],
  ['post', '/homework', 'homework', homework],
  ['put', '/homework/{homeworkId}', 'homeworkUpdate', { ...homework, version: 1, reason: 'Date' }],
  ['post', '/homework/{homeworkId}/status', 'planStatus', change],
];
const send = (method: string, path: string, body: unknown, caller = admin) =>
  call(path.replace(/\{\w+\}/, 'some-id'), caller, {
    method: method.toUpperCase(),
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** An empty reason is explained by the rule itself, which knows when one is needed. */
const leftToTheRule = (name: string) => /^reason: empty$/.test(name);

describe('every change of academic planning', () => {
  it.each(changes)(
    '%s %s refuses whatever breaks the contract',
    async (method, path, _, body) => {
      const { broken } = variantsOf(path, method, body);
      expect(broken.length).toBeGreaterThan(5);
      const before = saved();
      for (const variant of broken.filter((item) => !leftToTheRule(item.name))) {
        const answer = await send(method, path, variant.body);
        const problem = await answer.json();
        expect(answer.status, variant.name).toBe(422);
        expect(problem.code, variant.name).toBe('validation_failed');
        const named = Object.keys(problem.fields ?? {});
        // A name in two languages is marked as one field, and a refused body has no field.
        const place = variant.at.replace(/((?:^|\.)(?:name|title))\.(en|bn)$/, '$1') || 'body';
        expect(named, variant.name).toContain(place);
      }
      // Records, versions, history and messages of every school are what they were.
      expect(saved()).toBe(before);
      // Hundreds of requests, one after another.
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
    // Someone without the right to it does not learn how a request has to look.
    await refused(() => send(method, path, '{}', student), 403);
  });
});

describe('what was cut to size before', () => {
  it('saves 30 periods whole and refuses 31', async () => {
    const saved = await post('/period-templates', template(30));
    expect(saved.status).toBe(201);
    expect(saved.body.days[0].periods).toHaveLength(30);
    const { body } = await refused(() => post('/period-templates', template(31)), 422);
    expect(body.fields).toEqual({ 'days.0.periods': 'too_many_periods' });
  });

  it('refuses a number on a break instead of dropping it', async () => {
    const wrong = template(21);
    wrong.days[0]!.periods[20]!.number = 20;
    const { body } = await refused(() => post('/period-templates', wrong), 422);
    expect(body.fields).toEqual({ 'days.0.periods.20.number': 'only_lessons' });
  });

  describe('in a syllabus', () => {
    let draft: Curriculum;
    beforeEach(async () => {
      const maths = { yearId: 'year-2026', classId: 'c9', subjectId: 'mathematics' };
      draft = (await post('/curriculums', maths)).body;
    });
    const save = (more: Partial<SyllabusChapter>, version = draft.version) =>
      put(`/curriculums/${draft.id}`, { version, chapters: [{ ...chapter, ...more }] });
    const topics = (count: number) =>
      Array.from({ length: count }, (_, at) => ({ id: '', title: both(`Topic ${at + 1}`) }));

    it('saves 40 topics whole and refuses 41', async () => {
      const saved = await save({ topics: topics(40) });
      expect(saved.status).toBe(200);
      expect(saved.body.chapters[0].topics).toHaveLength(40);
      expect(saved.body.chapters[0].topics[39].title.en).toBe('Topic 40');
      const { body } = await refused(() => save({ topics: topics(41) }, 2), 422);
      expect(body.fields).toEqual({ 'chapters.0.topics': 'too_many_topics' });
    });

    it('saves 1000 letters whole and refuses 1001', async () => {
      const saved = await save({ objectives: 'ক'.repeat(limits.objectives) });
      expect(saved.body.chapters[0].objectives).toHaveLength(1000);
      const { body } = await refused(() => save({ objectives: 'a'.repeat(1001) }, 2), 422);
      expect(body.fields).toEqual({ 'chapters.0.objectives': 'too_long' });
    });

    it('refuses one ID for two chapters, because progress belongs to one', async () => {
      const [first] = draft.chapters;
      const chapters = [first, { ...first, title: both('Copy') }];
      const { body } = await refused(
        () => put(`/curriculums/${draft.id}`, { version: draft.version, chapters }),
        422,
      );
      expect(body.fields).toMatchObject({ 'chapters.1.id': 'twice' });
    });

    it('refuses an older version and people without the right', async () => {
      await save({});
      const { body } = await refused(() => save({}, 1), 409);
      expect(body.code).toBe('stale_record');
      await refused(
        () => put(`/curriculums/${draft.id}`, { version: 2, chapters: [chapter] }, student),
        403,
      );
    });
  });

  it('keeps a reason of 500 letters and refuses 501', async () => {
    const row = data().timetables.find((item) => item.status === 'published')!;
    const withdraw = (letters: number) =>
      post(`/timetables/${row.id}/withdrawal`, {
        version: row.version,
        reason: 'r'.repeat(letters),
      });
    const { body } = await refused(() => withdraw(501), 422);
    expect(body.fields).toEqual({ reason: 'too_long' });
    expect((await withdraw(500)).body.code).not.toBe('validation_failed');
  });

  it('keeps every topic and note of a progress entry', async () => {
    const id = data().curriculums.find((row) => row.id === 'syllabus-mathematics-c9-2')!.id;
    const { body: view } = await get(`/curriculums/${id}/progress?sectionId=c9-b`, nasrin);
    const chapterId = data()
      .curriculums.find((row) => row.id === id)!
      .chapters.at(-1)!.id;
    const at = view.chapters.find((row: { chapterId: string }) => row.chapterId === chapterId);
    const progress = {
      sectionId: 'c9-b',
      chapterId,
      version: at.version,
      status: 'in_progress',
      topicIds: [],
      lessonsTaught: 1,
      note: 'n'.repeat(501),
    };
    const send = (more: object, caller = nasrin) =>
      post(`/curriculums/${id}/progress`, { ...progress, ...more }, caller);
    const { body } = await refused(() => send({}), 422);
    expect(body.fields).toEqual({ note: 'too_long' });
    await refused(() => send({ note: '', topicIds: 'all' }), 422);
    await refused(() => send({ note: '' }, delwar));
    const saved = await send({ note: 'n'.repeat(500) });
    expect(saved.status).toBe(200);
    expect(
      data()
        .progress.find((row) => row.chapterId === chapterId && row.sectionId === 'c9-b')!
        .lines.at(-1)!.note,
    ).toHaveLength(500);
  });
});
