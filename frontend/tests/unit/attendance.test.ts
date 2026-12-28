// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AttendanceRegister } from '@/api/types';
import { clock } from '@/mocks/clock';
import { emptySum, addMark, tallyOf } from '@/mocks/rules/attendance';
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
  guardian,
  nasrin,
  post,
  principal,
  refused,
  student,
} from './phase-03';
import {
  kaniz,
  lessonAt,
  mark,
  marks,
  nextLesson,
  open,
  registers,
  sadia,
  saveDraft,
  submit,
  today,
} from './phase-04';

setUpMockApi();

const s = (key: string) => `std_rajarbag_${key}`;
const absences = (account: string) =>
  data().notifications.filter(
    (row) => row.kind === 'attendance' && 'userId' in row.to && row.to.userId === account,
  );
const summary = async (query: string, caller = nasrin) =>
  (await get(`/attendance/summary?${query}`, caller)).body;

describe('taking attendance', () => {
  it('knows the lesson, the roster and the rules of the date', async () => {
    const register = await open((await nextLesson()).id);
    expect(register).toMatchObject({ state: 'scheduled', version: 0, checkpoint: 'after_break' });
    expect(register.official).toBe(false);
    expect(register.entries).toHaveLength(11);
    expect(register.entries.every((entry) => entry.status === 'unmarked')).toBe(true);
    // A teacher gets the name, the roll and the school's own ID, and nothing else.
    expect(Object.keys(register.entries[0]!.student).sort()).toEqual([
      'id',
      'institutionalId',
      'name',
      'roll',
    ]);
  });

  it('keeps a draft with students who are not marked yet, and never fills them in', async () => {
    const register = await open((await nextLesson()).id);
    const answer = await saveDraft(register, [
      mark(s('s131'), 'present'),
      mark(s('s132'), 'absent'),
    ]);
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, '/attendance/sessions/{sessionId}', 'put', 200);
    expect(answer.body).toMatchObject({ state: 'draft', version: 1 });
    expect(answer.body.counts).toMatchObject({ present: 1, absent: 1, unmarked: 9, total: 11 });
    // Nothing is told and nothing counts before it is submitted.
    expect(data().absenceNotices).toEqual([]);
    expect((await open(register.id)).entries[2]!.status).toBe('unmarked');
  });

  it('submits all four marks with their details', async () => {
    const register = await open((await nextLesson()).id);
    const answer = await submit(
      register,
      marks(register, {
        [s('s131')]: 'absent',
        [s('s133')]: mark(s('s133'), 'late', { minutesLate: 15 }),
        [s('s134')]: mark(s('s134'), 'excused', { note: 'Told us beforehand' }),
        [s('s135')]: mark(s('s135'), 'present', { leftAt: '11:50' }),
      }),
    );
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, '/attendance/sessions/{sessionId}/submission', 'post', 200);
    expect(answer.body).toMatchObject({ state: 'submitted', version: 1, mayRecord: false });
    expect(answer.body.counts).toEqual({
      total: 11,
      present: 8,
      absent: 1,
      late: 1,
      excused: 1,
      unmarked: 0,
    });
    const seat = data().registers.find((row) => row.id === register.id)!.entries[0]!;
    expect(seat).toMatchObject({ studentId: s('s131'), roll: 1, status: 'absent' });
    expect(data().enrollments.some((row) => row.id === seat.enrollmentId)).toBe(true);
    expect(data().audit[0]).toMatchObject({ action: 'submitted', resource: 'attendance_session' });
  });

  it('refuses unmarked, missing, repeated and unknown students as a whole', async () => {
    const register = await open((await nextLesson()).id);
    const all = marks(register);
    const cases: [unknown[], string, string][] = [
      [[mark(s('s131'), 'unmarked'), ...all.slice(1)], 'entries.0.status', 'unmarked'],
      [all.slice(1), 'entries', 'left_out'],
      [[...all, all[0]!], 'entries.11.studentId', 'twice'],
      [[...all, mark(s('s121'), 'present')], 'entries.11.studentId', 'not_in_section'],
      [[...all, mark('nobody', 'present')], 'entries.11.studentId', 'not_in_section'],
    ];
    for (const [entries, field, code] of cases) {
      const { body } = await refused(() => submit(register, entries), 422);
      expect(body.fields).toEqual({ [field]: code });
    }
  });

  it('checks minutes and early exits against the policy of the date', async () => {
    const register = await open((await nextLesson()).id);
    const cases: [object, string][] = [
      [mark(s('s131'), 'present', { minutesLate: 15 }), 'not_late'],
      [mark(s('s131'), 'late', { minutesLate: 5 }), 'still_on_time'],
      [mark(s('s131'), 'late', { minutesLate: 40 }), 'counts_as_absent'],
      [mark(s('s131'), 'absent', { leftAt: '11:50' }), 'not_there'],
      [mark(s('s131'), 'present', { leftAt: '09:00' }), 'outside_day'],
    ];
    for (const [entry, code] of cases) {
      const { body } = await refused(() => saveDraft(register, [entry]), 422);
      expect(Object.values(body.fields!)).toEqual([code]);
    }
  });

  it('does the same submission once, however often it is sent', async () => {
    const register = await open((await nextLesson()).id);
    const entries = marks(register, { [s('s132')]: 'absent' });
    const [first, second] = [
      await submit(register, entries, nasrin, 'same-key-1'),
      await submit(register, entries, nasrin, 'same-key-1'),
    ];
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body).toEqual(first.body);
    expect(data().registers.filter((row) => row.id === register.id)).toHaveLength(1);
    const { body } = await refused(() => submit(register, entries, nasrin, 'other-key-1'), 409);
    expect(body).toMatchObject({ code: 'record_locked', fields: { session: 'submitted' } });
    // The same key with other marks is a different submission, not a repeated one.
    const other = marks(register, { [s('s133')]: 'absent' });
    await refused(() => submit(register, other, nasrin, 'same-key-1'), 409);
    // And a submitted register is not a draft again.
    await refused(() => saveDraft({ ...register, version: 1 }, entries), 409);
  });

  it('takes a repeated submission only when it says the same as the first', async () => {
    const register = await open((await nextLesson()).id);
    const entries = marks(register, { [s('s132')]: 'absent' });
    const key = 'same-key-2';
    const first = await submit(register, entries, nasrin, key);
    expect(first.status).toBe(200);
    const before = structuredClone(data());
    const others: [string, unknown[]][] = [
      ['one student twice and another left out', [entries[0]!, entries[0]!, ...entries.slice(2)]],
      ['one line too many', [...entries, entries[0]!]],
      ['one line too few', entries.slice(1)],
      ['nothing at all', []],
      ['another note', entries.map((entry) => ({ ...entry, note: 'Changed' }))],
      ['a student of another section', [mark(s('s121'), 'present'), ...entries.slice(1)]],
    ];
    for (const [, sent] of others) {
      const { body } = await refused(() => submit(register, sent, nasrin, key), 409);
      expect(body).toMatchObject({ code: 'record_locked', fields: { session: 'submitted' } });
    }
    await refused(() => submit({ ...register, version: 1 }, entries, nasrin, key), 409);
    // Someone else who may submit here cannot use the key of another person either.
    await refused(() => submit(register, entries, admin, key), 409);
    // A request that cannot be read is refused as such.
    await refused(() => submit(register, 'everyone', nasrin, key), 422);
    await refused(() => submit(register, [{ studentId: s('s131') }], nasrin, key), 422);
    expect(data()).toEqual(before);
    // The order of the lines and spaces around a note say nothing.
    const same = [...entries].reverse().map((entry) => ({ ...entry, note: '  ' }));
    const again = await submit(register, same, nasrin, key);
    expect([again.status, again.body]).toEqual([200, first.body]);
    expect(data()).toEqual(before);
  });

  it('notices when somebody else changed the register in the meantime', async () => {
    const register = await open((await nextLesson()).id);
    expect((await saveDraft(register, [mark(s('s131'), 'present')])).status).toBe(200);
    const { body } = await refused(() => submit(register, marks(register)), 409);
    expect(body.code).toBe('stale_record');
    await refused(() => saveDraft(register, []), 409);
  });

  it('opens an hour before the lesson and closes after the days of the policy', async () => {
    const lesson = await nextLesson();
    clock.now = '2026-11-17T10:24:00+06:00';
    const early = await open(lesson.id);
    expect(early).toMatchObject({ blocked: 'too_early', mayRecord: false });
    const { body } = await refused(() => saveDraft(early, []), 409);
    expect(body.fields).toEqual({ session: 'too_early' });
    clock.now = '2026-11-25T09:00:00+06:00';
    expect((await open(lesson.id)).blocked).toBe('too_late');
    await refused(() => submit(early, marks(early)), 409);
    // Whoever decides on corrections can still close the gap.
    expect((await submit(early, marks(early), admin)).status).toBe(200);
  });

  it('has none for a cancelled lesson, an examination, a holiday or a closed year', async () => {
    const lesson = await nextLesson();
    const register = await open(lesson.id);
    change((all) => {
      all.years.find((row) => row.id === register.year.id)!.status = 'completed';
    });
    const closed = await refused(() => saveDraft(register, []), 409);
    expect(closed.body).toMatchObject({
      code: 'record_locked',
      fields: { session: 'year_closed' },
    });
    clock.now = '2026-11-30T09:00:00+06:00';
    change((all) => {
      all.years.find((row) => row.id === register.year.id)!.status = 'active';
    });
    const exam = await registers('from=2026-11-30&to=2026-11-30&optional=true', admin);
    expect(exam).toEqual([]);
    const paused = await open('2026-11-30~routine-c9-b-2~c9-b-1-1');
    expect(paused).toMatchObject({ blocked: 'paused', mayRecord: false, overdue: false });
    const refusal = await refused(() => submit(paused, marks(paused)), 409);
    expect(refusal.body.fields).toEqual({ session: 'paused' });
    await refused(() => get('/attendance/sessions/2026-11-17~nothing~x', nasrin), 404);
    await refused(() => get('/attendance/sessions/%7E%7E', nasrin), 404);
  });

  it('allows one register for each time of the day, also after a new routine', async () => {
    const register = await open((await nextLesson()).id);
    await submit(register, marks(register));
    // The routine is replaced on the same day: the period after the break has another ID now.
    change((all) => {
      const row = all.timetables.find((item) => item.id === 'routine-c9-b-2')!;
      for (const entry of row.entries) entry.id = `moved-${entry.id}`;
    });
    const moved = (
      await registers(`from=${today}&to=${today}&sectionId=c9-b&optional=true`, admin)
    ).filter((item) => item.checkpoint === 'after_break');
    expect(moved).toHaveLength(1);
    const id = register.id.replace(/~(?=[^~]*$)/, '~moved-');
    const { body } = await refused(() => saveDraft({ id, version: 0 }, []), 409);
    expect(body.fields).toEqual({ session: 'duplicate' });
  });
});

describe('the roster of a date', () => {
  it('has whoever was enrolled on that day, and a submitted one stays as it was', async () => {
    const before = await open((await lessonAt('2026-11-12', 'c9-b', 'start_of_day')).id);
    expect(before.entries.map((entry) => entry.student.id)).toContain(s('s140'));
    change((all) => {
      const old = all.enrollments.find(
        (row) => row.studentId === s('s140') && row.sectionId === 'c9-b',
      )!;
      old.endsOn = '2026-11-16';
      old.closedAs = 'ended';
      all.enrollments.push({
        ...old,
        id: 'moved-1',
        sectionId: 'c9-a',
        roll: 40,
        startsOn: '2026-11-17',
        endsOn: null,
        closedAs: null,
      });
    });
    const roster = (register: AttendanceRegister) =>
      register.entries.map((entry) => entry.student.id);
    expect(roster(await open(before.id))).toEqual(roster(before));
    const now = await open((await nextLesson()).id);
    expect(roster(now)).not.toContain(s('s140'));
    const { body } = await refused(
      () => submit(now, [...marks(now), mark(s('s140'), 'present')]),
      422,
    );
    expect(body.fields).toEqual({ 'entries.10.studentId': 'not_in_section' });
    // The gap of the day before still belongs to the old section.
    const monday = await open((await lessonAt('2026-11-16', 'c9-b', 'after_break')).id);
    expect(roster(monday)).toContain(s('s140'));
    // The figures keep the student, marked as someone who left.
    const report = await summary('sectionId=c9-b&from=2026-11-01&to=2026-11-17');
    const row = report.students.find(
      (item: { student: { id: string } }) => item.student.id === s('s140'),
    );
    expect(row).toMatchObject({ active: false });
    expect(row.tally.counted).toBeGreaterThan(5);
  });

  it('leaves out someone who joins later', async () => {
    change((all) => {
      const row = all.enrollments.find(
        (item) => item.studentId === s('s139') && item.sectionId === 'c9-b',
      )!;
      row.startsOn = '2026-11-18';
    });
    const register = await open((await nextLesson()).id);
    expect(register.entries.map((entry) => entry.student.id)).not.toContain(s('s139'));
  });
});

describe('who may see and take attendance', () => {
  it('shows a subject teacher only their own lessons', async () => {
    const all = await registers('from=2026-11-08&to=2026-11-17&optional=true', golam);
    expect(all.length).toBeGreaterThan(3);
    expect(new Set(all.map((item) => item.subject.id))).toEqual(new Set(['physics']));
    // Neither a filter nor a guess opens the rest.
    expect(
      await registers('from=2026-11-08&to=2026-11-17&sectionId=c9-b&subjectId=english', golam),
    ).toEqual([]);
    const lesson = await nextLesson();
    await refused(() => get(`/attendance/sessions/${lesson.id}`, golam), 404);
    await refused(() => saveDraft({ id: lesson.id, version: 0 }, [], golam), 404);
    const range = 'from=2026-11-01&to=2026-11-17';
    await refused(() => get(`/attendance/summary?sectionId=c9-b&${range}`, golam), 404);
    await refused(
      () => get(`/attendance/summary?sectionId=c9-b&subjectId=english&${range}`, golam),
      404,
    );
    expect(
      (await get(`/attendance/summary?sectionId=c9-b&subjectId=physics&${range}`, golam)).status,
    ).toBe(200);
    await refused(
      () => get(`/attendance/students/${s('s131')}?sectionId=c9-b&${range}`, golam),
      404,
    );
  });

  it('gives a teacher who is not assigned nothing at all', async () => {
    const lesson = await nextLesson();
    for (const caller of [kaniz, delwar]) {
      await refused(() => get(`/attendance/sessions/${lesson.id}`, caller), 404);
      await refused(() => submit({ id: lesson.id, version: 0 }, [], caller), 404);
    }
  });

  it('is closed to students, families and other schools', async () => {
    const lesson = await nextLesson();
    for (const caller of [student, guardian]) {
      await refused(() => get(`/attendance/sessions/${lesson.id}`, caller), 403);
      await refused(() => get('/attendance/sessions?from=2026-11-17&to=2026-11-17', caller), 403);
      await refused(() => submit({ id: lesson.id, version: 0 }, [], caller), 403);
      await refused(() => get('/attendance/corrections', caller), 403);
    }
    const foreign = { ...nasrin, tenant: 'shapla' };
    const answer = await refused(() => get(`/attendance/sessions/${lesson.id}`, foreign));
    expect(JSON.stringify(answer.body)).not.toContain('Class 9');
    const other = { account: 'usr_nadia', tenant: 'shapla' };
    const list = await get('/attendance/sessions?from=2026-11-17&to=2026-11-17', other);
    expect(list.body.items ?? []).toEqual([]);
  });

  it('keeps the assistant head to the shift', async () => {
    const day = (await get(`/attendance/daily?date=${today}`, assistant)).body;
    expect(day.sections.length).toBeGreaterThan(0);
    expect(new Set(day.sections.map((row: { shiftId: string }) => row.shiftId))).toEqual(
      new Set(['day']),
    );
    const lesson = await nextLesson();
    await refused(() => get(`/attendance/sessions/${lesson.id}`, assistant), 404);
    const list = (await get('/attendance/corrections', assistant)).body;
    expect(list.pageInfo.total).toBe(0);
    await refused(
      () =>
        post(
          '/attendance/corrections/correction-3/decision',
          { version: 1, decision: 'approved', note: '' },
          assistant,
        ),
      404,
    );
  });

  it('lets a substitute take exactly the one lesson, on its own date', async () => {
    const lesson = await nextLesson();
    change((all) => {
      all.covers.push({
        ...all.covers[0]!,
        id: 'cover-test',
        version: 1,
        status: 'assigned',
        date: lesson.date,
        sectionId: 'c9-b',
        subjectId: 'mathematics',
        regularTeacherId: 'usr_nasrin',
        teacherId: 'usr_kaniz',
        startsAt: '11:25',
        endsAt: '12:05',
      });
    });
    const register = await open(lesson.id, kaniz);
    expect(register).toMatchObject({ substitute: true, mayRecord: true, maySubmit: true });
    // Another subject teacher of the section stays out, and so does the rest of the week.
    const monday = await lessonAt('2026-11-16', 'c9-b', '08:55');
    await refused(() => get(`/attendance/sessions/${monday.id}`, kaniz), 404);
    expect((await submit(register, marks(register), kaniz)).status).toBe(200);
    clock.now = '2026-11-18T09:00:00+06:00';
    await refused(() => get(`/attendance/sessions/${lesson.id}`, kaniz), 404);
  });

  /** A class without a routine that someone covers once, in the lesson that runs now. */
  const looseLesson = () => {
    change((all) => {
      all.timetables = all.timetables.filter((row) => row.sectionId !== 'c9-b');
      all.covers.push({
        ...all.covers[0]!,
        id: 'cover-loose',
        version: 1,
        status: 'assigned',
        date: today,
        sectionId: 'c9-b',
        subjectId: 'mathematics',
        regularTeacherId: 'usr_nasrin',
        teacherId: 'usr_kaniz',
        startsAt: '10:35',
        endsAt: '11:15',
      });
    });
    return 'cover~cover-loose';
  };
  const cancel = () =>
    post(
      '/cover-assignments/cover-loose/cancellation',
      { version: 1, reason: 'The class goes on an excursion' },
      admin,
    );

  it('ends a substitute’s draft together with the substitution', async () => {
    const id = looseLesson();
    const register = await open(id, kaniz);
    expect(register).toMatchObject({ state: 'scheduled', mayRecord: true, substitute: true });
    const draft = (await saveDraft(register, marks(register), kaniz)).body as AttendanceRegister;
    expect(draft).toMatchObject({ state: 'draft', version: 1 });
    expect((await cancel()).status).toBe(200);
    const saved = structuredClone(data().registers.find((row) => row.id === id));
    const told = data().notifications.length;

    // The class is not theirs any more, so neither are the names in the draft.
    await refused(() => submit(draft, marks(draft), kaniz), 404);
    await refused(() => saveDraft(draft, marks(draft), kaniz), 404);
    await refused(() => get(`/attendance/sessions/${id}`, kaniz), 404);
    // Those who reach the section can read it. The lesson itself does not take place for anyone.
    for (const caller of [nasrin, admin]) {
      expect(await open(id, caller)).toMatchObject({
        state: 'draft',
        blocked: 'lesson_gone',
        mayRecord: false,
        maySubmit: false,
        overdue: false,
        teacher: null,
      });
      for (const write of [submit, saveDraft]) {
        const { body } = await refused(() => write(draft, marks(draft), caller), 409);
        expect(body.fields).toEqual({ session: 'lesson_gone' });
      }
    }
    expect(data().registers.find((row) => row.id === id)).toEqual(saved);
    expect(data().notifications).toHaveLength(told);
  });

  it('keeps what a substitute submitted before the substitution was cancelled', async () => {
    const id = looseLesson();
    const register = await open(id, kaniz);
    const entries = marks(register, { [s('s132')]: 'absent' });
    const done = await submit(register, entries, kaniz, 'loose-key-1');
    expect(done.status).toBe(200);
    expect((await cancel()).status).toBe(200);
    const kept = await open(id, admin);
    expect(kept).toMatchObject({ state: 'submitted', version: 1, substitute: true });
    expect(kept.teacher).toEqual(done.body.teacher);
    expect(kept.entries).toEqual(done.body.entries);
    expect(kept.history).toEqual(done.body.history);
    // The answer that got lost can still be fetched, and nothing else can be sent.
    expect((await submit(register, entries, kaniz, 'loose-key-1')).status).toBe(200);
    await refused(() => submit(register, [], kaniz, 'loose-key-1'), 409);
  });

  it('has no attendance in a substitute lesson on a day the school closes', async () => {
    const id = looseLesson();
    const register = await open(id, kaniz);
    await saveDraft(register, marks(register), kaniz);
    change((all) => {
      const event = all.events[0]!;
      all.events.push({
        ...event,
        id: 'event-closed',
        category: 'closure',
        status: 'scheduled',
        startsOn: today,
        endsOn: today,
      });
    });
    const draft = { id, version: 1 };
    for (const write of [submit, saveDraft]) {
      const { body } = await refused(() => write(draft, marks(register), kaniz), 409);
      expect(body.fields).toEqual({ session: 'paused' });
    }
  });

  it('lets a new routine take over from a draft of the old one', async () => {
    const register = await open((await nextLesson()).id);
    await saveDraft(register, marks(register));
    change((all) => {
      const row = all.timetables.find((item) => item.id === 'routine-c9-b-2')!;
      for (const entry of row.entries) entry.id = `moved-${entry.id}`;
    });
    const { body } = await refused(() => submit({ ...register, version: 1 }, marks(register)), 409);
    expect(body.fields).toEqual({ session: 'lesson_gone' });
    // The abandoned draft does not stand in the way of the lesson that takes place.
    const moved = await open(register.id.replace(/~(?=[^~]*$)/, '~moved-'));
    expect(moved).toMatchObject({ checkpoint: 'after_break', blocked: null, mayRecord: true });
    expect((await submit(moved, marks(moved))).status).toBe(200);
  });

  it('ends with the role', async () => {
    const lesson = await lessonAt(today, 'c9-b', '08:55');
    expect((await get(`/attendance/sessions/${lesson.id}`, golam)).status).toBe(200);
    change((all) => {
      for (const row of all.assignments) {
        if (row.memberId === 'mbr_rajarbag_golam') row.revokedAt = '2026-11-17T09:00:00+06:00';
      }
    });
    const { status } = await refused(() => get(`/attendance/sessions/${lesson.id}`, golam));
    expect([403, 404]).toContain(status);
  });
});

describe('telling families', () => {
  /** s132 has a verified guardian, s133 has one whose link still waits. */
  const link = (key: string, status: string) =>
    data().guardianLinks.find((row) => row.studentId === s(key) && row.status === status);

  it('tells a verified guardian once, whatever is sent again', async () => {
    const verified = link('s132', 'verified')!;
    const userId = data().members.find((row) => row.id === verified.memberId)!.userId;
    const before = absences(userId).length;
    const register = await open((await nextLesson()).id);
    const entries = marks(register, { [s('s132')]: 'absent' });
    const answer = await submit(register, entries, nasrin, 'guardian-key');
    expect(answer.body.told).toBe(1);
    await submit(register, entries, nasrin, 'guardian-key');
    expect(absences(userId)).toHaveLength(before + 1);
    expect(absences(userId)[0]!.title.en).toContain('absent');
  });

  it('tells nobody whose link is waiting or was ended', async () => {
    change((all) => {
      for (const row of all.guardianLinks) {
        if (row.studentId === s('s138')) row.status = 'revoked';
      }
    });
    const count = data().notifications.length;
    const register = await open((await nextLesson()).id);
    const answer = await submit(
      register,
      marks(register, { [s('s133')]: 'absent', [s('s138')]: 'absent', [s('s131')]: 'late' }),
    );
    expect(answer.body.told).toBe(0);
    expect(data().notifications).toHaveLength(count);
  });

  it('shows the message to that family only', async () => {
    const register = await open((await nextLesson()).id);
    await submit(register, marks(register, { [s('tahmid')]: 'absent' }));
    const own = (await get('/notifications', guardian)).body;
    expect(JSON.stringify(own)).toContain('Tahmid');
    const other = (await get('/notifications', sadia)).body;
    expect(JSON.stringify(other)).not.toContain('was marked absent');
  });
});

describe('corrections', () => {
  const submitted = async () => {
    const register = await open((await nextLesson()).id);
    return (await submit(register, marks(register, { [s('s132')]: 'absent' })))
      .body as AttendanceRegister;
  };
  const ask = (register: AttendanceRegister, body: object = {}, caller = nasrin) =>
    post(
      `/attendance/sessions/${register.id}/corrections`,
      {
        version: register.version,
        reason: 'Came in with a note from the office',
        entries: [mark(s('s132'), 'late', { minutesLate: 12 })],
        ...body,
      },
      caller,
    );
  const decide = (id: string, body: object, caller = principal) =>
    post(`/attendance/corrections/${id}/decision`, { version: 1, note: '', ...body }, caller);

  it('changes nothing until someone else approves, and then keeps both values', async () => {
    const register = await submitted();
    const asked = await ask(register);
    expect(asked.status).toBe(201);
    expectToMatch(asked.body, '/attendance/sessions/{sessionId}/corrections', 'post', 201);
    expect((await open(register.id)).entries[1]!.status).toBe('absent');
    expect((await open(register.id)).openCorrection).toBe(true);
    const done = await decide(asked.body.id, { decision: 'approved' });
    expect(done.status).toBe(200);
    expectToMatch(done.body, '/attendance/corrections/{correctionId}/decision', 'post', 200);
    const now = await open(register.id);
    expect(now.version).toBe(register.version + 1);
    expect(now.entries[1]).toMatchObject({ status: 'late', minutesLate: 12 });
    expect(now.history[0]).toMatchObject({
      kind: 'corrected',
      by: { en: 'Mahbub Alam' },
      reason: 'Came in with a note from the office',
      changes: [{ before: { status: 'absent' }, after: { status: 'late', minutesLate: 12 } }],
    });
    expect(now.history.map((event) => event.kind)).toEqual(['corrected', 'submitted', 'started']);
    // The family that heard of an absence hears that it was none.
    const guardianId = data().absenceNotices.find((row) => row.studentId === s('s132'))!.userId;
    expect(absences(guardianId)[0]!.title.en).toContain('Corrected');
    expect(absences('usr_nasrin')[0]!.title.en).toContain('approved');
  });

  it('compares a repeated submission with what was sent first, also after a correction', async () => {
    const register = await open((await nextLesson()).id);
    const entries = marks(register, { [s('s132')]: 'absent' });
    const send = (sent: unknown, caller = nasrin) => submit(register, sent, caller, 'first-key-1');
    const first = (await send(entries)).body as AttendanceRegister;
    const { id } = (await ask(first)).body;
    expect((await decide(id, { decision: 'approved' })).status).toBe(200);
    const before = structuredClone(data());
    const corrected = marks(register, {
      [s('s132')]: mark(s('s132'), 'late', { minutesLate: 12 }),
    });
    for (const sent of [
      [],
      corrected,
      marks(register),
      [entries[0]!, entries[0]!, ...entries.slice(2)],
    ]) {
      const { body } = await refused(() => send(sent), 409);
      expect(body.fields).toEqual({ session: 'submitted' });
    }
    await refused(() => send(entries, admin), 409);
    // The real repetition is still answered, with the register as it is now, and tells nobody.
    const again = await send(entries);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(await open(register.id));
    expect(again.body.entries[1]).toMatchObject({ status: 'late' });
    expect(data()).toEqual(before);
  });

  describe('told to families', () => {
    /** One guardian with two verified children in the section, as the office would link them. */
    const twoChildren = () => {
      const link = data().guardianLinks.find(
        (row) => row.studentId === s('s132') && row.status === 'verified',
      )!;
      change((all) => {
        all.guardianLinks.push({ ...link, id: 'link-second', studentId: s('s134') });
        all.members.find((row) => row.id === link.memberId)!.status = 'active';
      });
      const { userId } = data().members.find((row) => row.id === link.memberId)!;
      return { link, userId, own: { account: userId } };
    };
    const inbox = async (caller: { account: string }) =>
      JSON.stringify((await get('/notifications', caller)).body);

    it('leaves out a guardian whose link to this child ended, who still has another', async () => {
      const { link, userId, own } = twoChildren();
      const register = await submitted();
      expect(await inbox(own)).toContain('was marked absent');
      const revoked = await post(
        `/guardian-links/${link.id}/revocation`,
        { version: link.version, basis: 'court_order', reason: 'Decision of the court' },
        admin,
      );
      expect(revoked.status).toBe(200);
      const before = absences(userId).length;
      const { id } = (await ask(register)).body;
      expect((await decide(id, { decision: 'approved' })).status).toBe(200);
      expect(absences(userId)).toHaveLength(before);
      expect(await inbox(own)).not.toContain('Corrected');
      // The account itself is in use as before, and the other child is still theirs.
      expect((await get('/notifications', own)).status).toBe(200);
    });

    it('still reaches the same guardian about the child that is theirs', async () => {
      const { own } = twoChildren();
      const register = await submitted();
      const { id } = (await ask(register)).body;
      await decide(id, { decision: 'approved' });
      expect(await inbox(own)).toContain('Corrected');
    });

    it.each(['suspended', 'role ended'])('leaves out an account that is %s', async (end) => {
      const { link, userId } = twoChildren();
      const register = await submitted();
      change((all) => {
        if (end === 'suspended') {
          all.members.find((row) => row.id === link.memberId)!.status = 'suspended';
        } else {
          for (const row of all.assignments) {
            if (row.memberId === link.memberId) row.revokedAt = clock.now;
          }
        }
      });
      const before = absences(userId).length;
      const { id } = (await ask(register)).body;
      expect((await decide(id, { decision: 'approved' })).status).toBe(200);
      expect(absences(userId)).toHaveLength(before);
    });
  });

  it('needs a reason, a real change and the newest version', async () => {
    const register = await submitted();
    const problem = async (body: object, status: number) =>
      (await refused(() => ask(register, body), status)).body;
    expect((await problem({ reason: '  ' }, 422)).fields).toHaveProperty('reason');
    expect((await problem({ entries: [] }, 422)).fields).toHaveProperty('entries');
    expect((await problem({ entries: [mark(s('s132'), 'absent')] }, 422)).fields).toEqual({
      'entries.0.status': 'same',
    });
    expect((await problem({ entries: [mark(s('s132'), 'unmarked')] }, 422)).fields).toEqual({
      'entries.0.status': 'unmarked',
    });
    expect((await problem({ entries: [mark(s('s121'), 'present')] }, 422)).fields).toEqual({
      'entries.0.studentId': 'not_in_section',
    });
    expect((await problem({ version: 9 }, 409)).code).toBe('stale_record');
    expect((await ask(register)).status).toBe(201);
    expect((await problem({}, 409)).fields).toEqual({ session: 'open_correction' });
  });

  it('is decided once, by someone with the right who did not ask', async () => {
    const register = await submitted();
    const { id } = (await ask(register)).body;
    await refused(() => decide(id, { decision: 'approved' }, nasrin), 403);
    await refused(() => decide(id, { decision: 'approved' }, sadia), 403);
    await refused(() => decide(id, { decision: 'approved', version: 4 }), 409);
    expect((await decide(id, { decision: 'approved' })).status).toBe(200);
    const { body } = await refused(() => decide(id, { decision: 'approved', version: 2 }), 409);
    expect(body.fields).toEqual({ decision: 'already_decided' });
  });

  it('refuses with a note, and leaves the record as it was', async () => {
    const register = await submitted();
    const { id } = (await ask(register)).body;
    const { body } = await refused(() => decide(id, { decision: 'rejected' }), 422);
    expect(body.fields).toEqual({ note: 'required' });
    const done = await decide(id, { decision: 'rejected', note: 'The gate has no entry' });
    expect(done.body).toMatchObject({ status: 'rejected', note: 'The gate has no entry' });
    expect(await open(register.id)).toMatchObject({ version: register.version });
    expect((await open(register.id)).history).toHaveLength(2);
    // Then another request can follow.
    expect((await ask(register)).status).toBe(201);
  });

  it('nobody approves their own request, also with both roles', async () => {
    const register = await submitted();
    change((all) => {
      const policy = all.policies.corrections[0]!.corrections!;
      policy.requestedBy = [...policy.requestedBy, 'principal'];
    });
    const asked = await ask(register, {}, principal);
    expect(asked.status).toBe(201);
    const { body } = await refused(() => decide(asked.body.id, { decision: 'approved' }), 403);
    expect(body.fields).toEqual({ decision: 'own_request' });
  });
});

describe('figures', () => {
  it('counts each school day once and says what it counted', async () => {
    const report = await summary('sectionId=c9-b&from=2026-11-01&to=2026-11-17');
    expect(report.basis).toBe('day');
    expect(report.schoolDays).toBe(report.days.length);
    expect(new Set(report.days.map((day: { date: string }) => day.date)).size).toBe(
      report.days.length,
    );
    const { counted, present, late, absent, attended, percent } = report.tally;
    expect(counted).toBe(present + late + absent);
    expect(attended).toBe(present + late);
    expect(percent).toBe(Math.round((attended / counted) * 1000) / 10);
  });

  it('counts two times of a day as two sessions of one day when the policy says so', async () => {
    const before = await summary('sectionId=c9-b&from=2026-11-09&to=2026-11-12');
    change((all) => {
      for (const row of all.policies.attendance) row.attendance!.countBy = 'session';
    });
    const after = await summary('sectionId=c9-b&from=2026-11-09&to=2026-11-12');
    expect(after.basis).toBe('session');
    expect(after.schoolDays).toBe(before.schoolDays);
    expect(after.days.length).toBeGreaterThan(before.days.length);
  });

  it('gives no percentage without a submitted register', async () => {
    // Friday and Saturday have no lessons, so there is nothing to miss.
    const weekend = await summary('sectionId=c9-b&from=2026-11-13&to=2026-11-14');
    expect(weekend).toMatchObject({ schoolDays: 0, pending: 0, days: [] });
    expect(weekend.tally).toMatchObject({ counted: 0, percent: null });
    const day = (await get(`/attendance/daily?date=${today}`, admin)).body;
    const missing = day.sections.find(
      (row: { section: { id: string } }) => row.section.id === 'c6-b',
    );
    expect(missing).toMatchObject({ tally: null, official: { state: 'scheduled', overdue: true } });
    expect(day.submitted).toBeLessThan(day.expected);
  });

  it('follows each date’s own rules for late and excused students', () => {
    const rules = { lateCountsAsPresent: true, excused: 'left_out' } as const;
    const sum = (items: Parameters<typeof addMark>[1][], by: Parameters<typeof addMark>[2]) => {
      const total = emptySum();
      for (const item of items) addMark(total, item, by);
      return tallyOf(total);
    };
    const four = (['present', 'late', 'absent', 'excused', 'unmarked'] as const).map((status) => ({
      status,
    }));
    expect(sum(four, rules)).toMatchObject({ counted: 3, attended: 2, percent: 66.7 });
    expect(sum(four, { lateCountsAsPresent: false, excused: 'absent' })).toMatchObject({
      counted: 4,
      attended: 1,
      percent: 25,
    });
    expect(sum([], rules).percent).toBeNull();
  });

  it('keeps the policy a register was taken by', async () => {
    const lesson = await lessonAt('2026-11-10', 'c9-b', 'start_of_day');
    const before = await summary('sectionId=c9-b&from=2026-11-10&to=2026-11-10');
    change((all) => {
      const [first] = all.policies.attendance;
      all.policies.attendance.unshift({
        ...structuredClone(first!),
        revision: 99,
        effectiveFrom: '2026-11-17',
        attendance: { ...first!.attendance!, lateCountsAsPresent: false, lateAfterMinutes: 1 },
      });
    });
    expect((await open(lesson.id)).policy.revision).not.toBe(99);
    const after = await summary('sectionId=c9-b&from=2026-11-10&to=2026-11-10');
    expect(after.tally).toEqual(before.tally);
    expect((await open((await nextLesson()).id)).policy.revision).toBe(99);
  });

  it('shows one student with every register behind the figure', async () => {
    const path = `/attendance/students/${s('s133')}?sectionId=c9-b&from=2026-11-01&to=2026-11-17`;
    const { status, body } = await get(path, nasrin);
    expect(status).toBe(200);
    expectToMatch(body, '/attendance/students/{studentId}', 'get', 200);
    const counted = body.records.filter((row: { counted: boolean }) => row.counted);
    expect(
      counted.filter((row: { value: { status: string } }) => row.value.status !== 'excused'),
    ).toHaveLength(body.tally.counted);
    expect(body.records.length).toBeGreaterThan(counted.length);
    await refused(() => get(path.replace('s133', 's121'), nasrin), 404);
  });

  it('refuses filters and ranges that mean nothing', async () => {
    const range = 'from=2026-11-01&to=2026-11-17';
    for (const query of [
      '',
      'from=2026-11-31&to=2026-12-02',
      'from=2026-11-17&to=2026-11-01',
      'from=2026-01-01&to=2026-11-01',
      `${range}&state=finished`,
      `${range}&pending=maybe`,
      `${range}&page=0`,
    ]) {
      await refused(() => get(`/attendance/sessions?${query}`, nasrin), 422);
    }
    await refused(() => get('/attendance/daily?date=today', admin), 422);
    await refused(() => get('/attendance/corrections?status=open', admin), 422);
    await refused(() => get(`/attendance/summary?${range}`, nasrin), 422);
  });
});
