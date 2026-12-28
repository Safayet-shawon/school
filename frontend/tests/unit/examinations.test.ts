// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ExamConflict, ExamInput } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { admin, assistant, golam, guardian, nasrin, post, put, get, student } from './phase-03';
import { mahbub } from './phase-04';
import {
  annual,
  created,
  december,
  examOf,
  examStep,
  key,
  newExam,
  ok,
  rafiqul,
  session,
} from './phase-06';

setUpMockApi();

const schedule = async (id: string, sessions: object[], caller = rafiqul) => {
  const { summary } = await examOf(id);
  return put(`/examinations/exams/${id}/schedule`, { version: summary.version, sessions }, caller);
};
const check = async (id: string, sessions: object[]) => {
  const body = await ok(
    post(`/examinations/exams/${id}/schedule/check`, { version: 1, sessions }, rafiqul),
  );
  return (body.conflicts as ExamConflict[]).map((item) => item.code);
};
const create = (more: Parameters<typeof newExam>[0], caller = rafiqul) =>
  post('/examinations/exams', newExam(more), caller);

describe('setting up an examination', () => {
  it('starts as a draft that only the office sees', async () => {
    const exam = await created();
    expect(exam.summary.stage).toBe('draft');
    expect(exam.summary.registers.total).toBe(0);
    expect((await get(`/examinations/exams/${exam.summary.id}`, nasrin)).status).toBe(200);
    expect((await get(`/examinations/exams/${exam.summary.id}`, golam)).status).toBe(404);
  });

  it('is for the examination office', async () => {
    expect((await create({}, golam)).status).toBe(403);
    expect((await create({}, assistant)).status).toBe(403);
    expect((await create({}, student)).status).toBe(403);
    expect((await create({}, guardian)).status).toBe(403);
    expect((await create({}, admin)).status).toBe(201);
  });

  it('saves one examination when the same form arrives twice', async () => {
    const body = newExam();
    const first = await ok(post('/examinations/exams', body, rafiqul), 201);
    const again = await ok(post('/examinations/exams', body, rafiqul), 201);
    expect(again.summary.id).toBe(first.summary.id);
    const other = await post(
      '/examinations/exams',
      { ...body, name: { en: 'Other', bn: 'অন্য' } },
      rafiqul,
    );
    expect(other.status).toBe(409);
  });

  it.each<[string, Partial<ExamInput>, string, string]>([
    ['a closed year', { yearId: 'year-2025' }, 'yearId', 'closed'],
    ['an unknown type', { typeId: 'ext_none' }, 'typeId', 'unknown'],
    ['a term of another year', { termId: 'term-2025-1' }, 'termId', 'other_year'],
    ['an end before the start', { endsOn: '2026-12-01' }, 'endsOn', 'before_start'],
    ['days outside the year', { endsOn: '2027-01-02' }, 'endsOn', 'outside_year'],
    ['marks before the examination', { marksOpenOn: '2026-12-01' }, 'marksOpenOn', 'before_exam'],
    ['rules that are not in force', { gradingRevision: 9 }, 'gradingRevision', 'not_in_force'],
    [
      'a section without a subject',
      { sectionIds: ['c9-a', 'c9-b', 'c9-c'] },
      'sectionIds',
      'without_subject',
    ],
  ])('refuses %s', async (_, more, field, code) => {
    const answer = await create(more);
    expect(answer.status).toBe(422);
    expect(answer.body.fields[field]).toBe(code);
  });

  it('refuses parts that cannot work together', async () => {
    const [subject] = newExam().subjects;
    const [part] = subject!.components;
    const withParts = (more: object, parts: object[]) =>
      create({ subjects: [{ ...subject!, ...more, components: parts as never }] });
    const above = await withParts({}, [{ ...part, passMarks: 21 }]);
    expect(above.body.fields).toEqual({ 'subjects.0.components.0.passMarks': 'above_max' });
    const weights = await withParts({ combine: 'weights' }, [{ ...part, weight: 90 }]);
    expect(weights.body.fields).toEqual({ 'subjects.0.components': 'weights' });
    const low = await withParts({ passPercent: 20 }, [part!]);
    expect(low.body.fields).toEqual({ 'subjects.0.passPercent': 'below_general' });
    const none = await withParts({}, []);
    expect(none.body.fields).toEqual({ 'subjects.0.components': 'required' });
  });

  it('keeps names of types unique and refuses an old version', async () => {
    const body = { name: { en: 'Viva', bn: 'মৌখিক' }, category: 'continuous', active: true };
    const type = await ok(post('/examinations/types', body, rafiqul), 201);
    expect((await post('/examinations/types', body, rafiqul)).body.fields).toEqual({
      name: 'duplicate',
    });
    const path = `/examinations/types/${type.id}`;
    await ok(put(path, { ...body, version: 1, active: false }, rafiqul));
    expect((await put(path, { ...body, version: 1 }, rafiqul)).body.code).toBe('stale_record');
    expect((await create({ typeId: type.id })).body.fields).toEqual({ typeId: 'unknown' });
  });
});

describe('the schedule', () => {
  it('finds what cannot take place', async () => {
    const { summary } = await created();
    const found = (more: object, ...others: object[]) =>
      check(summary.id, [session(more), ...others]);
    expect(await found({})).toEqual([]);
    expect(await found({ date: '2026-12-16' })).toContain('closed_day');
    expect(await found({ date: '2026-12-10' })).toContain('outside_exam');
    expect(await found({ startsAt: '11:00', endsAt: '10:00' })).toContain('time_order');
    expect(await found({ sectionIds: ['c9-a', 'c9-c'] })).toContain('wrong_section');
    expect(await found({ examSubjectId: 'none' })).toContain('wrong_subject');
    expect(await found({ startsAt: '14:00', endsAt: '15:00' })).toContain('outside_shift');
    expect(await found({ sectionIds: ['c9-a'] })).toContain('not_scheduled');
    expect(await found({ roomIds: [] })).toEqual(['no_room']);
    const twice = await found({}, session({ id: 'second' }));
    expect(twice).toEqual(
      expect.arrayContaining(['duplicate_session', 'section_twice', 'room_twice']),
    );
  });

  it('knows the sessions of other examinations', async () => {
    const { summary } = await created({
      startsOn: '2026-11-29',
      endsOn: '2026-12-02',
      marksOpenOn: '2026-11-29',
    });
    const found = await check(summary.id, [session({ date: '2026-11-29', roomIds: ['room-307'] })]);
    expect(found).toEqual(expect.arrayContaining(['section_other_exam', 'room_other_exam']));
  });

  it('is published only without a conflict, and then opens a register for every section', async () => {
    const { summary } = await created();
    const { id } = summary;
    expect((await examStep(id, 'schedule/publication', { note: '' })).body.fields).toEqual({
      schedule: 'empty',
    });
    await ok(schedule(id, [session({ date: '2026-12-16' })]));
    expect((await examStep(id, 'schedule/publication', { note: '' })).body.fields).toEqual({
      schedule: 'has_conflicts',
    });
    await ok(schedule(id, [session()]));
    const exam = await ok(examStep(id, 'schedule/publication', { note: '' }));
    expect(exam.summary.stage).toBe('scheduled');
    expect(exam.summary.registers.total).toBe(2);
    expect(exam.may).toMatchObject({ configure: false, changeDates: true });
    // The teacher sees it from now on, and was told.
    const own = await ok(get('/me/examinations', nasrin));
    expect(own.registers.map((row: { exam: { id: string } }) => row.exam.id)).toContain(id);
    const news = await ok(get('/notifications', nasrin));
    expect(JSON.stringify(news)).toContain('The schedule is ready: Test of the tests');
  });

  it('keeps every published version, and asks why it changes', async () => {
    const exam = await examOf(annual);
    const sessions = exam.sessions.map((item, index) =>
      index === 0 ? { ...item, startsAt: '09:30', endsAt: '12:30' } : item,
    );
    expect((await examStep(annual, 'schedule/publication', { note: 'x' })).body.fields).toEqual({
      schedule: 'no_changes',
    });
    await ok(schedule(annual, sessions));
    // Until it is published, everybody else reads the old times.
    const seen = await examOf(annual, golam);
    expect(seen.sessions[0]!.startsAt).toBe('09:00');
    expect((await examStep(annual, 'schedule/publication', { note: ' ' })).status).toBe(422);
    const next = await ok(examStep(annual, 'schedule/publication', { note: 'Fog in the morning' }));
    expect(next.scheduleVersions.map((row: { version: number }) => row.version)).toEqual([3, 2, 1]);
    expect(next.scheduleVersions[1].sessions[0].startsAt).toBe('09:00');
    expect((await examOf(annual, golam)).sessions[0]!.startsAt).toBe('09:30');
  });

  it('locks the setup once others rely on it', async () => {
    const { config, summary } = await examOf(annual);
    const change = (more: object) =>
      put(
        `/examinations/exams/${annual}`,
        { ...config, version: summary.version, submissionKey: key(), ...more },
        rafiqul,
      );
    const [first, ...rest] = config.subjects;
    expect((await change({ subjects: [{ ...first!, weight: 3 }, ...rest] })).body.fields).toEqual({
      subjects: 'locked',
    });
    expect((await change({ marksCloseOn: '2026-12-01' })).status).toBe(200);
    expect((await change({ marksCloseOn: '2026-12-18' })).body.code).toBe('stale_record');
  });

  it('is cancelled with a reason, and never comes back', async () => {
    expect((await examStep(annual, 'cancellation', { reason: ' ' })).status).toBe(422);
    const exam = await ok(examStep(annual, 'cancellation', { reason: 'Flood' }));
    expect(exam.summary.stage).toBe('cancelled');
    expect((await examStep(annual, 'schedule/publication', { note: 'x' })).status).toBe(409);
  });

  it('shows a schedule in preparation only to those who prepare it', async () => {
    const path = '/examinations/schedule?from=2026-12-01&to=2026-12-31';
    const ids = async (caller: typeof rafiqul) =>
      (await ok(get(path, caller))).map((item: { exam: { id: string } }) => item.exam.id);
    expect(await ids(rafiqul)).toContain(december);
    expect(await ids(golam)).not.toContain(december);
    // Golam teaches physics in 9-A and 9-B, and reads those sessions only.
    const own = await ok(get(path, golam));
    expect(new Set(own.map((item: { subject: { id: string } }) => item.subject.id))).toEqual(
      new Set(['physics']),
    );
    expect((await get('/examinations/schedule?from=2026-12-31&to=2026-12-01', golam)).status).toBe(
      422,
    );
  });
});

describe('the workspace of the controller', () => {
  it('counts the work from the records', async () => {
    const overview = await ok(get('/examinations/overview', rafiqul));
    const of = (kind: string, exam: string) =>
      overview.work.find(
        (item: { kind: string; exam: { id: string } | null }) =>
          item.kind === kind && item.exam?.id === exam,
      )?.count;
    expect(of('verification', 'exm_model')).toBe(3);
    expect(of('missing_marks', 'exm_model')).toBe(4);
    expect(of('publication', 'exm_phy')).toBe(1);
    expect(of('schedule', december)).toBe(1);
    expect(of('admit_cards', annual)).toBeGreaterThan(0);
    expect(overview.activity.length).toBe(8);
    expect(JSON.stringify(overview)).not.toContain('QP-26');
  });

  it('gives the principal approvals, and teachers no office work', async () => {
    const kinds = async (caller: typeof rafiqul) =>
      (await ok(get('/examinations/overview', caller))).work.map(
        (item: { kind: string }) => item.kind,
      );
    expect(await kinds(mahbub)).toEqual(expect.arrayContaining(['approval', 'corrections']));
    expect(await kinds(golam)).toEqual([]);
  });
});
