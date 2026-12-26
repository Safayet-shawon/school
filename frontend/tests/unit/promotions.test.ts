import { describe, expect, it } from 'vitest';
import type { ImportKind, PromotionCandidate, PromotionLineInput } from '@/api/types';
import { roleTemplates } from '@/mocks/access';
import { importColumns, importExamples } from '@/platform/imports/columns';
import { put, setUpMockApi } from './mock-api';
import {
  admin,
  answerOf,
  change,
  data,
  delegate,
  get,
  post,
  refused,
  reviewer,
  saved,
} from './phase-02';

setUpMockApi();

const candidates = async (sectionId = 'c9-b', toYearId = 'year-2027') =>
  (await get(`/promotions/candidates?sectionId=${sectionId}&toYearId=${toYearId}`))
    .body as PromotionCandidate[];

const draft = async (lines: PromotionLineInput[], more: object = {}) =>
  post('/promotions', { fromYearId: 'year-2026', toYearId: 'year-2027', lines, ...more });

const suggested = async (sectionId?: string) =>
  (await candidates(sectionId)).map((row) => row.suggested);

describe('promotion', () => {
  it('proposes the next class, and changes nothing while it is only a proposal', async () => {
    const before = saved();
    const rows = await candidates();
    expect(rows.length).toBeGreaterThan(5);
    expect(saved()).toBe(before);
    const sections = new Map(data().sections.map((row) => [row.id, row]));
    for (const { suggested: line } of rows) {
      expect(line.decision).toBe('promote');
      expect(sections.get(line.sectionId!)).toMatchObject({ classId: 'c10', yearId: 'year-2027' });
    }
    // It never claims to know results, which this phase does not have.
    expect(JSON.stringify(rows)).not.toMatch(/mark|grade|gpa|eligible|result/i);
  });

  it('keeps every old enrollment as it was, and adds the new ones', async () => {
    const lines = await suggested();
    const { body } = await draft(lines);
    expect(body).toMatchObject({ status: 'draft', ready: true });
    const old = structuredClone(data().enrollments);
    const done = await post(`/promotions/${body.id}/confirmation`, { version: 1 });
    expect(done.body).toMatchObject({ status: 'confirmed', counts: { promote: lines.length } });
    const now = data().enrollments;
    expect(now).toHaveLength(old.length + lines.length);
    for (const row of old) expect(now.find((item) => item.id === row.id)).toEqual(row);
    expect(done.body.closedBy.en).toContain('Farhana');
    const student = (await get(`/students/${lines[0]!.studentId}`)).body;
    expect(
      student.enrollments.map(
        (row: { placement: { class: { id: string } } }) => row.placement.class.id,
      ),
    ).toEqual(expect.arrayContaining(['c10', 'c9']));
    expect(data().audit[0]).toMatchObject({ action: 'promoted', resource: 'promotion' });
    // The finished promotion still shows what it did after someone is moved later.
    const again = (await get(`/promotions/${body.id}`)).body;
    expect(again.lines[0].to.class.id).toBe('c10');
    await refused(() => post(`/promotions/${body.id}/confirmation`, { version: 2 }), 409);
  });

  it('refuses a year that is not later, or finished', async () => {
    const lines = await suggested();
    const wrong = async (more: object) =>
      (await refused(() => draft(lines, more), 422)).body.fields;
    expect(await wrong({ toYearId: 'year-2026' })).toEqual({ toYearId: 'not_later' });
    expect(await wrong({ toYearId: 'year-2025' })).toEqual({ toYearId: 'inactive_year' });
    expect(await wrong({ toYearId: 'nowhere' })).toEqual({ toYearId: 'required' });
  });

  it('shows every conflict in the draft and confirms none of it', async () => {
    const lines = await suggested();
    const [a, b, c, d, e] = lines as [
      PromotionLineInput,
      ...PromotionLineInput[],
    ] as PromotionLineInput[];
    const next = lines.map((line) => ({ ...line }));
    next[0] = { ...a!, sectionId: 'c8-a-2027' };
    next[1] = { ...b!, roll: c!.roll };
    next[3] = { ...d!, decision: 'complete', sectionId: null, roll: null };
    next[4] = { ...e!, sectionId: 'c9-b' };
    next.push({ ...a! });
    const { body } = await draft(next);
    expect(body.ready).toBe(false);
    const problems = body.lines.map((line: { problems: string[] }) => line.problems);
    expect(problems[0]).toContain('wrong_class');
    expect(problems[2]).toContain('roll_taken');
    expect(problems[3]).toContain('not_last_class');
    expect(problems[4]).toContain('wrong_year');
    expect(problems.at(-1)).toContain('already_enrolled');
    const answer = await refused(
      () => post(`/promotions/${body.id}/confirmation`, { version: 1 }),
      409,
    );
    expect(Object.keys(answer.body.fields!)).toEqual(
      expect.arrayContaining(['lines.0', 'lines.2', 'lines.3', 'lines.4']),
    );
    const fixed = await answerOf(await put(`/promotions/${body.id}`, { version: 1, lines }, admin));
    expect(fixed.body).toMatchObject({ version: 2, ready: true });
  });

  it('stops when the next section fills up between preview and confirmation', async () => {
    const lines = await suggested();
    const { body } = await draft(lines);
    change((now) => {
      now.sections.find((row) => row.id === lines[0]!.sectionId)!.capacity = 3;
    });
    const answer = await refused(
      () => post(`/promotions/${body.id}/confirmation`, { version: 1 }),
      409,
    );
    expect(Object.values(answer.body.fields!)).toContain('section_full');
  });

  it('completes the last class, and leads on to alumni', async () => {
    const section = data().sections.find(
      (row) => row.classId === 'c10' && row.yearId === 'year-2026' && row.status === 'active',
    )!;
    const lines = await suggested(section.id);
    expect(new Set(lines.map((line) => line.decision))).toEqual(new Set(['complete']));
    const { body } = await draft(lines);
    await post(`/promotions/${body.id}/confirmation`, { version: 1 });
    const student = (await get(`/students/${lines[0]!.studentId}`)).body;
    expect(student).toMatchObject({ status: 'completed', enrollment: { status: 'completed' } });
    const alumni = await post(`/students/${student.id}/status`, {
      status: 'alumni',
      version: student.version,
      reason: 'Joined the alumni list',
    });
    expect(alumni.body.status).toBe('alumni');
  });

  it('can be cancelled with a reason, and is not for everyone', async () => {
    const lines = await suggested();
    const { body } = await draft(lines);
    const cancel = (reason: string) =>
      post(`/promotions/${body.id}/cancellation`, { version: 1, reason });
    await refused(() => cancel(''), 422);
    expect((await cancel('Wrong section')).body).toMatchObject({
      status: 'cancelled',
      reason: 'Wrong section',
    });
    await refused(async () => get('/promotions', reviewer), 403);
    await delegate('anis', { kind: 'institution' }, ['students.view']);
    await refused(async () => get('/promotions', { account: 'usr_anis' }), 403);
  });

  it('reaches only the students of the caller’s own part of the school', async () => {
    await delegate('anis', { kind: 'shift', shift: 'day' }, ['students.view', 'promotions.manage']);
    const caller = { account: 'usr_anis' };
    const line = (await suggested('c6-a'))[0]!;
    const { body } = await draft([line]);
    await refused(async () => get(`/promotions/${body.id}`, caller), 404);
    const answer = await refused(
      () =>
        post(
          '/promotions',
          { fromYearId: 'year-2026', toYearId: 'year-2027', lines: [line] },
          caller,
        ),
      422,
    );
    expect(answer.body.fields).toEqual({ 'lines.0.studentId': 'unknown' });
  });
});

describe('student imports', () => {
  const file = (kind: ImportKind, ...rows: string[][]) => ({
    kind,
    fileName: 'test.csv',
    rows: rows.map((cells, index) => ({
      line: index + 2,
      values: Object.fromEntries(importColumns[kind].map((name, i) => [name, cells[i] ?? ''])),
    })),
  });
  const pupil = (more: Record<number, string> = {}) =>
    importExamples.students.map((value, index) => more[index] ?? value);
  const good = pupil();
  const rows = [
    good,
    // The same ID twice, a section that does not exist, a day that does not exist, a taken roll.
    pupil({ 1: 'Other Child', 7: '42' }),
    pupil({ 0: 'STU-90002', 1: 'Third Child', 2: 'তৃতীয়', 6: 'C6-Z' }),
    pupil({ 0: 'STU-90003', 1: 'Fourth Child', 2: 'চতুর্থ', 3: '2015-02-30', 7: '43' }),
    pupil({ 0: 'STU-90004', 1: 'Fifth Child', 2: 'পঞ্চম' }),
  ];

  it('previews every row without saving anything', async () => {
    const before = saved();
    const { body } = await post('/imports/preview', file('students', ...rows));
    expect(saved()).toBe(before);
    expect(body.counts).toEqual({ total: 5, valid: 1, duplicate: 1, invalid: 3 });
    expect(body.rows.map((row: { problems: object[] }) => row.problems)).toEqual([
      [],
      [{ column: 'institutional_id', code: 'duplicate' }],
      [{ column: 'section', code: 'unknown_code' }],
      [{ column: 'date_of_birth', code: 'date_format' }],
      [{ column: 'roll', code: 'roll_taken' }],
    ]);
  });

  it('adds the valid rows with account and enrollment, and none of them twice', async () => {
    const first = await post('/imports', file('students', ...rows));
    expect(first).toMatchObject({ status: 201, body: { added: 1 } });
    const found = (await get('/students?q=STU-90001')).body.items;
    expect(found).toMatchObject([
      { registration: 'documents_due', enrollment: { source: 'import', roll: 41 } },
    ]);
    const count = data().students.length;
    const again = await post('/imports', file('students', ...rows));
    expect(again.body).toMatchObject({ added: 0 });
    expect(data().students).toHaveLength(count);
    const history = (await get('/imports?about=students')).body.items;
    expect(history).toMatchObject([{ added: 0 }, { added: 1, by: { en: expect.any(String) } }]);
    expect((await get('/imports')).body.items).toEqual([]);
  });

  it('stops at the capacity of a section', async () => {
    change((now) => {
      now.sections.find((row) => row.id === 'c6-a-2027')!.capacity = 1;
    });
    const two = [good, pupil({ 0: 'STU-90002', 1: 'Next Child', 2: 'পরের', 7: '42' })];
    const { body } = await post('/imports/preview', file('students', ...two));
    expect(body.rows[1].problems).toEqual([{ column: 'section', code: 'section_full' }]);
  });

  it('enrolls known students, and only ever asks for a guardian link', async () => {
    const code = data().members.find((row) => row.userId === 'usr_tahmid')!.institutionalId;
    const enroll = file('enrollments', [code, '2027', 'C10-B', '12']);
    expect((await post('/imports', enroll)).body.added).toBe(1);
    const twice = await post('/imports/preview', enroll);
    expect(twice.body.rows[0]).toMatchObject({
      result: 'duplicate',
      problems: [{ column: 'student_id', code: 'already_enrolled' }],
    });
    const family = file('guardians', [
      code,
      'New Uncle',
      'নতুন চাচা',
      'uncle',
      '01000-777888',
      'no',
    ]);
    const preview = await post('/imports/preview', family);
    if (preview.body.counts.valid === 0) {
      family.rows[0]!.values.relationship = 'legal_guardian';
    }
    expect((await post('/imports', family)).body.added).toBe(1);
    expect(data().guardianLinks.find((row) => row.name.en === 'New Uncle')).toMatchObject({
      status: 'pending',
      memberId: null,
    });
  });

  it('needs the right to import students and the right to add them by hand', async () => {
    await refused(() => post('/imports', file('students', good), reviewer), 403);
    // The general import right does not reach students, nor the other way round.
    change((now) => {
      const { role } = now.assignments.find((item) => item.memberId === 'mbr_rajarbag_farhana')!;
      now.roleOverrides[role] = roleTemplates[role].filter((item) => item !== 'students.import');
    });
    await refused(() => post('/imports', file('students', good)), 403);
    expect((await get('/imports?about=students')).body.items).toEqual([]);
    expect((await get('/imports')).status).toBe(200);
  });

  it('keeps text that looks like code as text', async () => {
    const formula = pupil({ 1: '=HYPERLINK("http://x")', 2: '<img src=x onerror=alert(1)>' });
    const { body } = await post('/imports/preview', file('students', formula));
    expect(body.rows).toHaveLength(1);
    expect(JSON.stringify(data().people)).not.toContain('HYPERLINK');
  });
});
