// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import {
  admin,
  assistant,
  change,
  data,
  delwar,
  get,
  golam,
  nasrin,
  post,
  put,
  refused,
  remove,
  student,
} from './phase-03';

setUpMockApi();

const maths = { yearId: 'year-2026', classId: 'c9', subjectId: 'mathematics' };
const path = '/curriculums/syllabus-mathematics-c9-2';

const chapter = (more: object = {}) => ({
  id: 'new',
  termId: 'term-2026-3',
  title: { en: 'Coordinates', bn: 'স্থানাঙ্ক' },
  objectives: 'Read a point on a grid',
  topics: [{ id: 'new-topic', title: { en: 'Axes', bn: 'অক্ষ' } }],
  plannedLessons: 6,
  targetDate: '2026-11-26',
  ...more,
});

describe('versions of a syllabus', () => {
  it('starts a new version from the approved one and leaves that one alone', async () => {
    const before = structuredClone(data().curriculums);
    const { status, body } = await post('/curriculums', maths);
    expect(status).toBe(201);
    expectToMatch(body, '/curriculums', 'post', 201);
    expect(body).toMatchObject({ status: 'draft', revision: 3 });
    const saved = await put(`/curriculums/${body.id}`, {
      version: body.version,
      chapters: [...body.chapters, chapter()],
    });
    expect(saved.body.chapters).toHaveLength(7);
    expect(data().curriculums.slice(0, before.length)).toEqual(before);
    await refused(() => post('/curriculums', maths), 409);
  });

  it('keeps the progress and the older versions when the new one is approved', async () => {
    const before = structuredClone(data().progress);
    const { body } = await post('/curriculums', maths);
    const saved = await put(`/curriculums/${body.id}`, {
      version: 1,
      chapters: [...body.chapters, chapter()],
    });
    const answer = await post(`/curriculums/${body.id}/approval`, {
      version: saved.body.version,
      note: 'Agreed in the meeting',
    });
    expect(answer.body).toMatchObject({ status: 'approved' });
    expect(data().progress).toEqual(before);
    const statuses = data()
      .curriculums.filter((row) => row.classId === 'c9' && row.subjectId === 'mathematics')
      .map((row) => row.status);
    expect(statuses).toEqual(['superseded', 'superseded', 'approved']);
    const progress = await get(`/curriculums/${body.id}/progress?sectionId=c9-b`);
    expect(progress.body.chapters[0]).toMatchObject({ status: 'completed' });
  });

  it('refuses an approved version, a stale one and an empty one', async () => {
    const approved = data().curriculums.find((row) => row.id === 'syllabus-mathematics-c9-2')!;
    await refused(() => put(path, { version: 1, chapters: approved.chapters }), 409);
    await refused(() => remove(path), 409);
    const { body } = await post('/curriculums', { ...maths, subjectId: 'english' });
    await refused(() => put(`/curriculums/${body.id}`, { version: 5, chapters: [] }), 409);
    await refused(() => post(`/curriculums/${body.id}/approval`, { version: 1, note: '' }), 422);
  });

  it.each([
    ['a date outside its term', { targetDate: '2026-03-01' }, 'chapters.0.targetDate'],
    ['a term of another year', { termId: 'term-2027-1' }, 'chapters.0.termId'],
    ['no lessons', { plannedLessons: 0 }, 'chapters.0.plannedLessons'],
    ['no Bangla name', { title: { en: 'A', bn: '' } }, 'chapters.0.title'],
  ])('refuses %s', async (_, more, field) => {
    const { body } = await post('/curriculums', { ...maths, subjectId: 'english' });
    const answer = await refused(() =>
      put(`/curriculums/${body.id}`, { version: 1, chapters: [chapter(more)] }),
    );
    expect(answer.body.fields?.[field]).toBeTruthy();
  });

  it('refuses a subject that the class does not take, and a closed year', async () => {
    await refused(() => post('/curriculums', { ...maths, classId: 'c6', subjectId: 'physics' }));
    await refused(() => post('/curriculums', { ...maths, yearId: 'year-2025' }), 409);
  });
});

describe('progress', () => {
  const update = (more: object = {}, caller = nasrin) =>
    post(
      `${path}/progress`,
      {
        sectionId: 'c9-b',
        chapterId: 'chapter-mathematics-c9-measures',
        version: 1,
        status: 'completed',
        topicIds: ['topic-mathematics-c9-measures-1', 'topic-mathematics-c9-measures-2'],
        lessonsTaught: 18,
        note: '',
        ...more,
      },
      caller,
    );

  it('counts planned lessons, never a made-up share', async () => {
    const { body } = await get(`${path}/progress?sectionId=c9-b`);
    // 14 + 18 + 16 completed, 20 to be revised but taught, 12 of 18: 80 of 96 lessons.
    expect(body.summary).toMatchObject({ percent: 83, completed: 3, pending: 3 });
    // Everything but statistics should be finished by now.
    expect(body.summary).toMatchObject({ expected: 90, behind: 2 });
  });

  it('adds a line and keeps every earlier one', async () => {
    const answer = await update();
    expect(answer.status).toBeLessThan(300);
    const own = answer.body.chapters.find(
      (row: { chapterId: string }) => row.chapterId === 'chapter-mathematics-c9-measures',
    );
    expect(own.history.map((row: { status: string }) => row.status)).toEqual([
      'completed',
      'in_progress',
    ]);
    expect(answer.body.summary.percent).toBe(90);
    await refused(() => update(), 409);
  });

  it('refuses a completed chapter with topics left, and lessons before the start', async () => {
    const left = await refused(() => update({ topicIds: [] }), 422);
    expect(left.body.fields).toEqual({ topicIds: 'topics_left' });
    await refused(() => update({ status: 'not_started', topicIds: [] }), 422);
    await refused(() => update({ status: 'finished' }), 422);
  });

  it('belongs to whoever teaches that subject in that section', async () => {
    await refused(() => update({}, golam), 404);
    await refused(() => update({}, delwar), 404);
    await refused(() => update({}, assistant), 403);
    await refused(() => update({}, student), 403);
    const other = await get(`${path}/progress?sectionId=c9-c`, nasrin);
    expect(other.status).toBe(404);
  });

  it('shows a teacher their own subjects, and drafts to nobody but the makers', async () => {
    const subjects = async (caller: object) =>
      (await get('/curriculums?yearId=year-2026', caller)).body.map(
        (row: { subject: { id: string }; class: { id: string } }) =>
          `${row.class.id}-${row.subject.id}`,
      );
    expect(await subjects(golam)).not.toContain('c9-mathematics');
    expect(await subjects(golam)).toContain('c9-physics');
    await refused(() => get('/curriculums/syllabus-bangla-c9-1', { account: 'usr_habibur' }), 404);
    await refused(() => post('/curriculums', { ...maths, subjectId: 'english' }, nasrin), 403);
  });
});

const plan = (more: object = {}) => ({
  title: 'Mean of a set of marks',
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  teacherId: 'usr_nasrin',
  date: '2026-11-23',
  lessonId: null,
  chapterId: 'chapter-mathematics-c9-statistics',
  topicIds: ['topic-mathematics-c9-statistics-2'],
  objectives: 'Find the mean of ten numbers',
  activities: '',
  materials: '',
  durationMinutes: 40,
  notes: '',
  ...more,
});
const work = (more: object = {}) => ({
  kind: 'homework',
  title: 'Find the mean',
  instructions: 'Questions 1 to 4',
  sectionId: 'c9-b',
  subjectId: 'mathematics',
  teacherId: 'usr_nasrin',
  lessonPlanId: null,
  chapterId: 'chapter-mathematics-c9-statistics',
  assignedOn: '2026-11-23',
  dueOn: '2026-11-25',
  files: [],
  ...more,
});

describe('lesson plans', () => {
  it('goes from the routine to a plan and on to homework', async () => {
    const day = await get('/schedule?from=2026-11-23&to=2026-11-23&sectionId=c9-b');
    const lesson = day.body.days[0].lessons.find(
      (row: { subject: { id: string } }) => row.subject.id === 'mathematics',
    );
    const saved = await post('/lesson-plans', plan({ lessonId: lesson?.id ?? null }), nasrin);
    expect(saved.status).toBe(201);
    expectToMatch(saved.body, '/lesson-plans', 'post', 201);
    expect(saved.body.term.id).toBe('term-2026-3');
    const home = await post('/homework', work({ lessonPlanId: saved.body.id }), nasrin);
    expect(home.status).toBe(201);
    expectToMatch(home.body, '/homework', 'post', 201);
    const again = await get(`/lesson-plans/${saved.body.id}`, nasrin);
    expect(again.body.homework).toBe(1);
  });

  it.each([
    ['a weekend', { date: '2026-11-20' }, 'date', 'closed_day'],
    ['a teacher without the class', { teacherId: 'usr_golam' }, 'teacherId', 'not_assigned'],
    [
      'a chapter of another subject',
      { chapterId: 'chapter-physics-c9-heat' },
      'chapterId',
      'unknown',
    ],
    ['a lesson of another day', { lessonId: '2026-11-22~routine-c9-b-2~x' }, 'lessonId', 'unknown'],
    ['no aim', { objectives: ' ' }, 'objectives', 'required'],
  ])('refuses %s', async (_, more, field, code) => {
    const { body } = await refused(() => post('/lesson-plans', plan(more), nasrin), 422);
    expect(body.fields?.[field]).toBe(code);
  });

  it('keeps a draft with its teacher until it is published', async () => {
    const classTeacher = { account: 'usr_delwar' };
    change((all) => {
      Object.assign(all.lessonPlans[1]!, { sectionId: 'c10-a' });
    });
    await refused(() => get('/lesson-plans/plan-2', classTeacher), 404);
    const shown = await post(
      '/lesson-plans/plan-2/status',
      { status: 'published', version: 1 },
      nasrin,
    );
    expect(shown.body.status).toBe('published');
    expect((await get('/lesson-plans/plan-2', classTeacher)).body.mayChange).toBe(false);
  });

  it('is not for another teacher, another class or a student', async () => {
    await refused(() => post('/lesson-plans', plan(), golam), 403);
    await refused(() => post('/lesson-plans', plan({ sectionId: 'c8-a' }), nasrin), 403);
    await refused(() => get('/lesson-plans', student), 403);
    await refused(() => put('/lesson-plans/plan-1', { ...plan(), version: 9 }, nasrin), 409);
  });
});

describe('homework', () => {
  it('asks why when families already have it, and keeps how it was', async () => {
    const before = data().homework[0]!;
    const body = work({ chapterId: before.chapterId, title: before.title, version: 2 });
    await refused(() => put('/homework/work-1', { ...body, reason: '' }, nasrin), 422);
    const answer = await put('/homework/work-1', { ...body, reason: 'Exam that day' }, nasrin);
    expect(answer.body.amendments).toHaveLength(2);
    expect(answer.body.amendments[0]).toMatchObject({
      reason: 'Exam that day',
      before: { dueOn: before.dueOn },
    });
  });

  it.each([
    ['a due date before it is given', { dueOn: '2026-11-22' }, 'dueOn'],
    [
      'a file of a kind nobody agreed on',
      { files: [{ name: 'a.exe', contentType: 'x', size: 1 }] },
      'files',
    ],
    ['a plan of another class', { sectionId: 'c9-a', lessonPlanId: 'plan-1' }, 'lessonPlanId'],
  ])('refuses %s', async (_, more, field) => {
    const { body } = await refused(() => post('/homework', work(more), nasrin), 422);
    expect(body.fields?.[field]).toBeTruthy();
  });
});

describe('the overview of the year', () => {
  it('takes the active year when none is named, so a page need not look it up first', async () => {
    const { body: reference } = await get('/academics/reference');
    const { body } = await get('/academics/overview');
    expect(body.yearId).toBe(reference.activeYearId);
    expect(body).toEqual((await get(`/academics/overview?yearId=${reference.activeYearId}`)).body);
  });

  it('adds up from the records it lists', async () => {
    const { body } = await get('/academics/overview');
    const { counts, sections } = body;
    expect(counts.sections).toBe(sections.length);
    expect(counts.published).toBe(6);
    expect(counts.published + counts.withoutRoutine).toBe(counts.sections);
    expect(counts.coursesWithoutTeacher).toBe(body.missingTeachers.length);
    expect(body.attention.map((row: { id: string }) => row.id)).toContain('routine-c11-a-1');
  });

  it('shows only the part of the school that someone may see', async () => {
    const { body } = await get('/academics/overview', assistant);
    expect(new Set(body.sections.map((row: { shiftId: string }) => row.shiftId))).toEqual(
      new Set(['day']),
    );
    expect(body.attention).toEqual([]);
    expect(JSON.stringify(body)).not.toContain('c9-b');
    const closed = await get('/academics/overview?yearId=year-2025');
    expect(closed.body.counts.published).toBe(0);
    expect((await get('/academics/overview', admin)).status).toBe(200);
  });
});
