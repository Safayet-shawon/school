// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AppNotification, OwnAttendance, OwnExam, OwnReport, OwnSupport } from '@/api/types';
import { clock } from '@/mocks/clock';
import { expectToMatch } from './contract-check';
import { setUpMockApi, type Caller } from './mock-api';
import { admin, change, data, delegate, get, guardian, post, principal, student } from './phase-02';
import { nasrin } from './phase-03';
import { mark, marks, nextLesson, open, submit } from './phase-04';
import { atClassTeacher, done, reported } from './phase-05';
import { annual, key, rafiqul } from './phase-06';

setUpMockApi();

const tahmid = 'std_rajarbag_tahmid';
const rakib = 'std_rajarbag_s001';
const stranger = 'std_rajarbag_s074';
const month = 'from=2026-11-01&to=2026-11-30';
const parts = [
  'routine?from=2026-11-15&to=2026-11-21',
  'homework',
  'subjects',
  `attendance?${month}`,
  'examinations',
  'support',
  'report?period=week&on=2026-11-17',
];
const about = (id: string, part: string) => `/me/students/${id}/${part}`;
const ofTahmid = async <T>(part: string, caller: Caller = student): Promise<T> => {
  const answer = await get(about(tahmid, part), caller);
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body;
};

const endLink = async (studentId: string) => {
  const link = data().guardianLinks.find(
    (row) => row.studentId === studentId && row.memberId === 'mbr_rajarbag_shirin',
  )!;
  const answer = await post(`/guardian-links/${link.id}/revocation`, {
    version: link.version,
    basis: 'family_request',
    reason: 'The family asked for it.',
  });
  expect(answer.status).toBe(200);
};

describe('what the portals answer', () => {
  it.each(parts)('%s keeps to the contract', async (part) => {
    const path = `/me/students/{studentId}/${part.split('?')[0]}`;
    for (const [id, caller] of [
      ['self', student],
      [tahmid, guardian],
      [rakib, guardian],
    ] as const) {
      const answer = await get(about(id, part), caller);
      expect(answer.status).toBe(200);
      expectToMatch(answer.body, path, 'get', 200);
    }
  });

  describe('dates that are only for the staff', () => {
    type WithEvents = { events: { title: { en: string } }[] };
    const titles = (rows: WithEvents[]) =>
      rows.flatMap(({ events }) => events.map(({ title }) => title.en));
    const deadline = 'Question papers due';
    const families = [
      ['a student', student, [tahmid, 'self']],
      ['a guardian', guardian, [tahmid, rakib]],
    ] as const;
    /** Moves the deadline and an open event to today, so that every answer could carry both. */
    const today = () =>
      change((draft) => {
        for (const row of draft.events) {
          if ([deadline, 'Guardian meeting for Class 10'].includes(row.title.en)) {
            row.startsOn = row.endsOn = '2026-11-17';
          }
        }
      });

    it.each(families)('are not in the routine of %s', async (_, caller, ids) => {
      for (const id of ids) {
        const week = await get(about(id, 'routine?from=2026-11-15&to=2026-11-21'), caller);
        expect(week.status).toBe(200);
        expect(week.body.days).toHaveLength(7);
        expect(titles(week.body.days)).toEqual(['Guardian meeting for Class 10']);
        const day = await get(about(id, 'routine?from=2026-11-19&to=2026-11-19'), caller);
        expect(titles(day.body.days)).toEqual([]);
        expect(JSON.stringify([week.body, day.body])).not.toContain('important_date');
      }
    });

    it.each(families)('are not in the day of the school of %s', async (_, caller) => {
      today();
      const day = await get('/me/school-day', caller);
      expect(day.status).toBe(200);
      expect(titles([day.body])).toEqual(['Guardian meeting for Class 10']);
    });

    it.each(families)('are not in the calendar of %s', async (_, caller) => {
      const calendar = await get('/me/calendar?from=2026-11-19&to=2026-11-21', caller);
      expect(titles([calendar.body])).toEqual(['Guardian meeting for Class 10']);
    });

    it('stay in what the staff read', async () => {
      const range = 'from=2026-11-19&to=2026-11-19';
      expect(titles((await get(`/me/routine?${range}`, nasrin)).body.days)).toContain(deadline);
      expect(titles((await get(`/schedule?${range}`, admin)).body.days)).toContain(deadline);
      today();
      expect(titles([(await get('/me/teaching-day', nasrin)).body])).toContain(deadline);
      const daily = await get('/attendance/daily?date=2026-11-17', admin);
      expect(titles([daily.body])).toContain(deadline);
    });
  });

  it('gives the date of the school and a calendar without the deadlines of the staff', async () => {
    const day = await get('/me/school-day', guardian);
    expectToMatch(day.body, '/me/school-day', 'get', 200);
    expect(day.body.date).toBe('2026-11-17');
    const range = 'from=2026-11-01&to=2026-12-31';
    const calendar = await get(`/me/calendar?${range}`, student);
    expectToMatch(calendar.body, '/me/calendar', 'get', 200);
    const titles = calendar.body.events.map((item: { title: { en: string } }) => item.title.en);
    expect(titles).toContain('Victory Day');
    expect(titles).not.toContain('Question papers due');
    expect(data().events.some((row) => row.title.en === 'Question papers due')).toBe(true);
    expect((await get(`/me/calendar?${range}`, nasrin)).status).toBe(403);
    expect((await get('/me/school-day', admin)).status).toBe(403);
  });

  it.each([
    `attendance?from=2026-01-01&to=2026-11-17`,
    'attendance?from=2026-11-31&to=2026-12-01',
    'report?period=year&on=2026-11-17',
    'report?period=week&on=yesterday',
    'routine?from=2026-01-01&to=2026-11-17',
  ])('%s is refused', async (part) => {
    expect((await get(about(tahmid, part), student)).status).toBe(422);
  });
});

describe('who may read about a student', () => {
  it('is nobody but the student and a linked guardian', async () => {
    for (const part of [...parts, `examinations/${annual}/admit-card`]) {
      expect((await get(about(stranger, part), student)).status, part).toBe(404);
      expect((await get(about(stranger, part), guardian)).status, part).toBe(404);
      expect((await get(about('self', part), guardian)).status, part).toBe(404);
      expect((await get(about(tahmid, part), admin)).status, part).toBe(404);
      expect((await get(about(tahmid, part), nasrin)).status, part).toBe(404);
      expect((await get(about(tahmid, part), {})).status, part).toBe(401);
    }
  });

  it('answers the same for a stranger and for nobody at all', async () => {
    const [known, unknown] = [
      await get(about(stranger, 'support'), guardian),
      await get(about('std_none', 'support'), guardian),
    ];
    expect(known).toEqual(unknown);
  });

  it('does not reach into another school', async () => {
    const other = 'std_shapla_tahmid';
    for (const part of parts) {
      expect((await get(about(other, part), student)).status, part).toBe(404);
      expect((await get(about(other, part), guardian)).status, part).toBe(404);
      const elsewhere = { ...guardian, tenant: 'shapla' };
      expect((await get(about(tahmid, part), elsewhere)).status, part).not.toBe(200);
    }
  });

  it('ends with the link, for one child and not for the other', async () => {
    await endLink(tahmid);
    for (const part of parts) {
      expect((await get(about(tahmid, part), guardian)).status, part).toBe(404);
      expect((await get(about(rakib, part), guardian)).status, part).toBe(200);
    }
    // The student still reads their own.
    expect((await get(about(tahmid, 'support'), student)).status).toBe(200);
  });

  it('refuses a page that was drawn for somebody else', async () => {
    const answer = await get(about(tahmid, 'support'), {
      ...guardian,
      headers: { 'X-Expected-Context': 'rajarbag/usr_tahmid' },
    });
    expect(answer.status).toBe(409);
    expect(answer.body.code).toBe('context_changed');
  });
});

describe('attendance', () => {
  it('is the figure the staff read, by the same rules', async () => {
    const own = await ofTahmid<OwnAttendance>(`attendance?${month}`);
    const staff = await get(`/attendance/summary?sectionId=c9-b&${month}`, nasrin);
    expect(staff.status, JSON.stringify(staff.body)).toBe(200);
    const row = staff.body.students.find(
      (item: { student: { id: string } }) => item.student.id === tahmid,
    );
    expect(own.tally).toEqual(row.tally);
    expect(own.tally.counted).toBeGreaterThan(0);
  });

  it('shows an absence once it is submitted, and never the note beside it', async () => {
    const lesson = await nextLesson();
    const before = await ofTahmid<OwnAttendance>(`attendance?${month}`);
    clock.now = `2026-11-17T${lesson.startsAt}:00+06:00`;
    const register = await open(lesson.id);
    const note = 'Private word about the family';
    const answer = await submit(
      register,
      marks(register, { [tahmid]: mark(tahmid, 'absent', { note }) }),
    );
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    const after = await get(about(tahmid, `attendance?${month}`), guardian);
    expect(after.body.records).toHaveLength(before.records.length + 1);
    expect(after.body.records[0]).toMatchObject({ date: '2026-11-17', status: 'absent' });
    expect(JSON.stringify(after.body)).not.toContain('Private word');
  });

  it('can be read for one subject', async () => {
    const all = await ofTahmid<OwnAttendance>(`attendance?${month}`);
    const maths = await ofTahmid<OwnAttendance>(`attendance?${month}&subjectId=mathematics`);
    expect(maths.basis).toBe('lesson');
    expect(maths.records.every((item) => item.subject.id === 'mathematics')).toBe(true);
    expect(maths.records.length).toBeLessThan(all.records.length);
    expect(maths.subjects).toEqual(all.subjects);
  });
});

describe('homework', () => {
  it('shows the mark of this student alone, without the words of the teacher', async () => {
    change((all) => {
      all.followUps.push({
        homeworkId: 'work-1',
        version: 1,
        reviewed: true,
        savedById: 'usr_nasrin',
        savedAt: clock.now,
        marks: [
          { studentId: tahmid, mark: 'not_done', note: 'Says the book is lost' },
          { studentId: stranger, mark: 'done', note: 'Neat work' },
        ],
      });
    });
    const answer = await get(about(tahmid, 'homework'), guardian);
    expect(answer.body[0]).toMatchObject({ id: 'work-1', mark: 'not_done' });
    const text = JSON.stringify(answer.body);
    expect(text).not.toContain('lost');
    expect(text).not.toContain(stranger);
  });
});

describe('examinations', () => {
  const issue = (...studentIds: string[]) =>
    post(
      `/examinations/exams/${annual}/admit-cards`,
      { submissionKey: key(), studentIds },
      rafiqul,
    );
  const cardPath = `examinations/${annual}/admit-card`;
  const annualOf = async (caller: Caller = student) =>
    (await ofTahmid<OwnExam[]>('examinations', caller)).find((item) => item.examId === annual)!;

  it('show only published schedules', async () => {
    const own = await ofTahmid<OwnExam[]>('examinations');
    expect(own.map((item) => item.examId)).not.toContain('exm_dec');
    change((all) => {
      all.exams.find((row) => row.id === annual)!.cancelled = true;
    });
    expect((await ofTahmid<OwnExam[]>('examinations')).map((item) => item.examId)).not.toContain(
      annual,
    );
  });

  it('name a seat only from a published plan, and only the own one', async () => {
    const { sessions } = await annualOf();
    expect(sessions.some((item) => item.seat)).toBe(true);
    change((all) => {
      for (const row of all.seating) row.published = [];
    });
    expect((await annualOf()).sessions.every((item) => item.seat === null)).toBe(true);
  });

  it('give the card once it is issued, to the student and the guardian', async () => {
    expect((await annualOf()).admitCard).toBe('not_ready');
    expect((await get(about(tahmid, cardPath), student)).status).toBe(404);
    expect((await issue(tahmid)).status).toBe(200);
    for (const caller of [student, guardian]) {
      expect((await annualOf(caller)).admitCard).toBe('available');
      const card = await get(about(tahmid, cardPath), caller);
      expect(card.status).toBe(200);
      expectToMatch(
        card.body,
        '/me/students/{studentId}/examinations/{examId}/admit-card',
        'get',
        200,
      );
      expect(card.body.institutionalId).toBe('STU-60412');
    }
    expect((await get(about(rakib, cardPath), guardian)).status).toBe(404);
  });

  it('take a card back that no longer fits the schedule', async () => {
    await issue(tahmid);
    change((all) => {
      const exam = all.exams.find((row) => row.id === annual)!;
      exam.schedules.push({ ...exam.schedules.at(-1)!, version: 3 });
    });
    expect((await annualOf()).admitCard).toBe('being_updated');
    expect((await get(about(tahmid, cardPath), student)).status).toBe(404);
  });

  it('hold a card back without a word about the reason', async () => {
    await issue(tahmid);
    const { summary } = await reported();
    change((all) => {
      for (const revision of all.policies.discipline) {
        revision.discipline!.warnings!.allowRestriction = true;
        revision.demonstration = false;
      }
      all.disciplineCases.find((row) => row.id === summary.id)!.level = 4;
    });
    const decide = async (path: string, more: object) => {
      const { version } =
        data().clearances.find((row) => row.studentId === tahmid) ?? ({ version: 0 } as const);
      return post(
        `/discipline/clearance/${tahmid}/${path}`,
        { version, submissionKey: key(), reason: 'Decided in a talk', ...more },
        principal,
      );
    };
    expect((await decide('review', {})).status).toBe(200);
    expect((await decide('decision', { decision: 'restrict' })).status).toBe(200);
    const exam = await annualOf(guardian);
    expect(exam.admitCard).toBe('ask_office');
    expect(JSON.stringify(exam)).not.toMatch(/restrict|Decided/);
    const card = await get(about(tahmid, cardPath), guardian);
    expect(card.status).toBe(404);
    expect(JSON.stringify(card.body)).not.toMatch(/restrict|clearance/);
  });

  it('never let a result out before it is published', async () => {
    const published = data().exams.filter((row) => row.results.length > 0);
    const report = await ofTahmid<OwnReport>('report?period=month&on=2026-11-17');
    const known = new Set(published.map((row) => row.id));
    expect(report.results.length).toBeGreaterThan(0);
    expect(report.results.every((item) => known.has(item.examId))).toBe(true);
    change((all) => {
      for (const row of all.exams) row.results = [];
    });
    const later = await ofTahmid<OwnReport>('report?period=month&on=2026-11-17');
    expect(later.results).toEqual([]);
  });
});

describe('support', () => {
  it('tells the student what to do, and nothing about the report', async () => {
    const kase = await reported();
    const own = await ofTahmid<OwnSupport>('support');
    expect(own.warning.level).toBe(1);
    expect(own.cases[0]).toMatchObject({ category: 'homework', status: expect.any(String) });
    expect(own.cases[0]!.tasks[0]!.instructions).toBe('Hand in the essay.');
    const text = JSON.stringify(own);
    for (const secret of [
      'was not handed in',
      'Class diary',
      'usr_sadia',
      kase.summary.reference,
      'Sadia',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('reaches a guardian only once the school wrote to them', async () => {
    const { summary } = await atClassTeacher();
    const before = await ofTahmid<OwnSupport>('support', guardian);
    expect(before).toMatchObject({ warning: { level: 0 }, cases: [] });
    await done(
      summary.id,
      'contacts',
      { kind: 'information', message: 'Please help with the essay.', answerBy: '2026-11-20' },
      nasrin,
    );
    const after = await ofTahmid<OwnSupport>('support', guardian);
    expect(after.warning.level).toBe(2);
    expect(after.cases).toHaveLength(1);
    expect(JSON.stringify(after)).not.toContain('essay is still missing');
  });

  it('forgets what was recorded by mistake', async () => {
    const { summary } = await reported();
    change((all) => {
      const row = all.disciplineCases.find((item) => item.id === summary.id)!;
      row.state = 'resolved';
      row.resolutions.push({
        outcome: 'recorded_in_error',
        reason: 'Another student',
        level: 1,
        policyRevision: 1,
        byId: 'usr_mahbub',
        at: clock.now,
        reopened: null,
      });
    });
    const own = await ofTahmid<OwnSupport>('support');
    expect(own.cases.map((item) => item.id)).not.toContain(summary.id);
    expect(own.warning.level).toBe(0);
  });
});

describe('reports', () => {
  it('begin the week on the day the school chose and compare with the week before', async () => {
    const report = await ofTahmid<OwnReport>('report?period=week&on=2026-11-17');
    expect([report.from, report.to, report.finished]).toEqual(['2026-11-15', '2026-11-21', false]);
    const week = await ofTahmid<OwnAttendance>('attendance?from=2026-11-15&to=2026-11-21');
    const last = await ofTahmid<OwnAttendance>('attendance?from=2026-11-08&to=2026-11-14');
    expect(report.attendance.tally).toEqual(week.tally);
    expect(report.attendance.previous).toEqual(last.tally);
  });
});

describe('notifications of a family', () => {
  const heard = async (caller: Caller): Promise<AppNotification[]> =>
    (await get('/notifications', caller)).body;

  it('say which child they are about, and go away with the link', async () => {
    change((all) => {
      const about = { kind: 'attendance', at: clock.now, target: 'children' } as const;
      const title = { en: 'Tahmid Rahman was marked absent', bn: 'অনুপস্থিত' };
      all.notifications.unshift(
        { id: 'ntf_a', ...about, title, studentId: tahmid, to: { userId: 'usr_shirin' } },
        { id: 'ntf_b', ...about, title, to: { childId: tahmid, guardianId: 'usr_shirin' } },
      );
    });
    const before = (await heard(guardian)).filter((item) => ['ntf_a', 'ntf_b'].includes(item.id));
    expect(before.map((item) => item.studentId)).toEqual([tahmid, tahmid]);
    expectToMatch(before, '/notifications', 'get', 200);
    await endLink(tahmid);
    expect(JSON.stringify(await heard(guardian))).not.toContain('Tahmid');
  });
});

describe('rights that change', () => {
  it('do not open the portal to an administrator with rights over students', async () => {
    const kamrul = { account: 'usr_kamrul' };
    await delegate('kamrul', { kind: 'sections', sectionIds: ['c9-b'] }, ['students.view']);
    expect((await get(`/students/${tahmid}`, kamrul)).status).toBe(200);
    expect((await get(about(tahmid, 'support'), kamrul)).status).toBe(404);
    expect((await get('/me/requests', kamrul)).status).toBe(403);
  });
});
