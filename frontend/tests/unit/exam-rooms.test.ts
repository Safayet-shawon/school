// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { DutyStaff, Seat, SeatingPlan } from '@/api/types';
import { clearanceOf } from '@/mocks/data/exam-rooms';
import { setUpMockApi } from './mock-api';
import { change, data, get, golam, guardian, post, put, refused, student } from './phase-03';
import { mahbub } from './phase-04';
import { newKey, nurjahan, reported } from './phase-05';
import { annual, examOf, examStep, key, ok, rafiqul, tahmidId } from './phase-06';

setUpMockApi();

const sessionId = (subject: string, date: string, group = 'c9') =>
  `ses_sub_annual_${group}_${subject}_2026-${date}`;
const bangla = sessionId('bangla', '11-29');
const english = sessionId('english', '11-30');
const maths = sessionId('mathematics', '12-01');
const seatingPath = (id: string) => `/examinations/exams/${annual}/sessions/${id}/seating`;
const rooms = [
  { roomId: 'room-307', rows: 4, columns: 3 },
  { roomId: 'room-308', rows: 4, columns: 3 },
];
const planOf = (id: string, caller = rafiqul): Promise<SeatingPlan> =>
  ok(get(seatingPath(id), caller));
const suggest = (more: object = {}, id = maths) =>
  ok(post(`${seatingPath(id)}/suggestion`, { rooms, order: 'mixed', ...more }, rafiqul));
const save = async (seats: Seat[], more: object = {}, id = maths) => {
  const { version } = await planOf(id);
  return put(seatingPath(id), { version, rooms, seats, ...more }, rafiqul);
};
const publish = async (id = maths, note = '') => {
  const { version } = await planOf(id);
  return post(`${seatingPath(id)}/publication`, { version, submissionKey: key(), note }, rafiqul);
};

describe('the seating plan', () => {
  it('is suggested by fixed rules, the same every time', async () => {
    const first = await suggest();
    expect(await suggest()).toEqual(first);
    expect(first.unassigned).toEqual([]);
    expect(first.seats).toHaveLength(21);
    const sectionOf = (id: string) =>
      data()
        .students.find((row) => row.id === id)!
        .id.split('_')[2];
    expect(sectionOf(first.seats[0].studentId)).not.toBe(sectionOf(first.seats[1].studentId));
    // Asking for a suggestion saves nothing.
    expect((await planOf(maths)).state).toBe('none');
  });

  it('says who has no seat, and never fills a room past its capacity', async () => {
    const small = await suggest({ rooms: [rooms[0]] });
    expect(small.seats).toHaveLength(12);
    expect(small.unassigned).toHaveLength(9);
    change((all) => {
      all.rooms.find((row) => row.id === 'room-307')!.capacity = 5;
    });
    expect((await suggest({ rooms: [rooms[0]] })).seats).toHaveLength(5);
  });

  it('finds everything that is wrong with a plan', async () => {
    const { seats } = (await suggest()) as { seats: Seat[] };
    const codes = async (changed: Seat[], more: object = {}) => {
      await ok(save(changed, more));
      const { problems, may } = await planOf(maths);
      expect(may.publish).toBe(false);
      await refused(() => publish(), 409);
      return problems.map((item) => item.code);
    };
    const [a, b, ...rest] = seats;
    expect(await codes([a!, b!])).toEqual(['unassigned']);
    expect(await codes([a!, { ...b!, ...a!, studentId: b!.studentId }, ...rest])).toContain(
      'seat_twice',
    );
    expect(await codes([a!, { ...b!, studentId: a!.studentId }, ...rest])).toContain(
      'student_twice',
    );
    expect(await codes([{ ...a!, row: 9 }, b!, ...rest])).toContain('outside_room');
    expect(await codes(seats, { rooms: [rooms[0]] })).toContain('outside_room');
    const foreign = data().enrollments.find((row) => row.sectionId === 'c8-a')!.studentId;
    expect(await codes([{ ...a!, studentId: foreign }, b!, ...rest])).toContain('not_eligible');
    change((all) => {
      all.rooms.find((row) => row.id === 'room-307')!.capacity = 4;
    });
    expect(await codes(seats)).toContain('over_capacity');
  });

  it('refuses a room that another session uses at that time', async () => {
    const { seats } = await suggest({
      rooms: [{ roomId: 'room-412', rows: 7, columns: 3 }],
    });
    await ok(save(seats, { rooms: [{ roomId: 'room-412', rows: 7, columns: 3 }] }));
    expect((await planOf(maths)).problems.map((item) => item.code)).toEqual(['room_busy']);
  });

  it('keeps earlier published plans, and asks why a new one is needed', async () => {
    const { seats } = await planOf(bangla);
    expect((await refused(() => publish(bangla, 'x'), 409)).body.fields).toEqual({
      seating: 'no_changes',
    });
    const [a, b, ...rest] = seats;
    const swapped = [
      { ...a!, studentId: b!.studentId },
      { ...b!, studentId: a!.studentId },
      ...rest,
    ];
    await ok(save(swapped, {}, bangla));
    expect((await planOf(bangla)).state).toBe('changed');
    await refused(() => publish(bangla), 422);
    const plan = await ok(publish(bangla, 'Two brothers sat side by side'));
    expect(plan.versions.map((item: { version: number }) => item.version)).toEqual([2, 1]);
    expect(plan.versions[1].seats).toEqual(seats);
  });

  it('is only for the examination office', async () => {
    for (const caller of [golam, student, guardian, nurjahan]) {
      await refused(() => get(seatingPath(bangla), caller), 403);
    }
    await refused(() => get(seatingPath('ses_none'), rafiqul), 404);
    const { version } = await planOf(english);
    await refused(
      () => put(seatingPath(english), { version: version - 1, rooms, seats: [] }, rafiqul),
      409,
    );
  });
});

const dutiesPath = `/examinations/exams/${annual}/duties`;
const staffFor = (id: string): Promise<DutyStaff[]> =>
  ok(get(`${dutiesPath}/staff?sessionId=${id}`, rafiqul));
const assign = (staffId: string, id = maths, roomId = 'room-308') =>
  post(dutiesPath, { submissionKey: key(), sessionId: id, roomId, staffId }, rafiqul);

describe('invigilators', () => {
  /** Everything at this session starts empty, so that each test sets up its own. */
  const clearDuties = () => change((all) => void (all.duties = []));

  it('are suggested with the reason why somebody cannot come', async () => {
    clearDuties();
    const staff = await staffFor(maths);
    const free = staff.filter((item) => item.problem === null);
    expect(free.length).toBeGreaterThan(1);
    await ok(assign(free[0]!.staff.id));
    const after = await staffFor(maths);
    expect(after.find((item) => item.staff.id === free[0]!.staff.id)!.problem).toBe('twice');
  });

  it('are nowhere twice, and never while they teach, are away or no longer work here', async () => {
    clearDuties();
    const [a, b] = (await staffFor(maths)).filter((item) => item.problem === null);
    const [first, second] = [a!.staff.id, b!.staff.id];
    const code = async (staffId: string, id = maths, roomId = 'room-308') =>
      (await refused(() => assign(staffId, id, roomId), 409)).body.fields;
    await ok(assign(first));
    expect(await code(second)).toEqual({ duty: 'room_full' });
    expect(await code(first, maths, 'room-307')).toEqual({ duty: 'twice' });
    expect(await code(first, sessionId('mathematics', '12-01', 'c10'), 'room-412')).toEqual({
      duty: 'overlapping_duty',
    });
    change((all) => {
      all.members.find((row) => row.userId === second)!.status = 'suspended';
    });
    expect(await code(second, maths, 'room-307')).toEqual({ duty: 'inactive' });
    change((all) => {
      all.members.find((row) => row.userId === second)!.status = 'active';
      all.availability.push({
        ...all.availability[0]!,
        id: 'limit-test',
        recordId: second,
        weekday: 2,
        startsAt: '08:00',
        endsAt: '10:00',
      });
    });
    expect(await code(second, maths, 'room-307')).toEqual({ duty: 'unavailable' });
  });

  it('are checked again when a duty is published', async () => {
    clearDuties();
    const [a] = (await staffFor(maths)).filter((item) => item.problem === null);
    const board = await ok(assign(a!.staff.id));
    const { id, version } = board.needs.flatMap(
      (item: { duties: { id: string; version: number }[] }) => item.duties,
    )[0];
    const send = (more = version) =>
      post(
        `${dutiesPath}/publication`,
        { submissionKey: key(), duties: [{ id, version: more }] },
        rafiqul,
      );
    await refused(() => send(7), 409);
    change((all) => {
      all.members.find((row) => row.userId === a!.staff.id)!.status = 'suspended';
    });
    expect((await refused(() => send(), 409)).body.fields).toEqual({ duty: 'inactive' });
    change((all) => {
      all.members.find((row) => row.userId === a!.staff.id)!.status = 'active';
    });
    const account = { account: a!.staff.id };
    const own = async () => (await ok(get('/me/examinations', account))).duties;
    // A draft is nobody's business yet.
    expect(await own()).toEqual([]);
    await ok(send());
    expect(await own()).toHaveLength(1);
    expect((await refused(() => send(), 409)).status).toBe(409);
  });

  it('can be replaced or excused, with a reason that stays', async () => {
    const duty = data().duties.find((row) => row.status === 'published')!;
    const [free] = (await staffFor(duty.sessionId)).filter((item) => item.problem === null);
    const step = (path: string, more: object) => {
      const row = data().duties.find((item) => item.id === duty.id)!;
      return post(
        `${dutiesPath}/${duty.id}/${path}`,
        { version: row.version, submissionKey: key(), ...more },
        rafiqul,
      );
    };
    if (free) {
      await refused(() => step('replacement', { staffId: free.staff.id, reason: '' }), 422);
      const board = await ok(step('replacement', { staffId: free.staff.id, reason: 'Ill' }));
      const old = board.past.find((item: { id: string }) => item.id === duty.id);
      expect(old).toMatchObject({ status: 'replaced' });
      expect(old.history[0]).toMatchObject({ kind: 'duty_replaced', reason: 'Ill' });
      await refused(() => step('cancellation', { reason: 'x' }), 409);
    } else {
      await ok(step('cancellation', { reason: 'Ill' }));
    }
    const mine = await ok(get('/me/examinations', { account: duty.staffId }));
    expect(mine.duties.map((item: { id: string }) => item.id)).not.toContain(duty.id);
  });

  it('see their own duties only', async () => {
    for (const { userId } of data().members.filter((row) => row.category === 'teacher')) {
      const { duties } = await ok(get('/me/examinations', { account: userId }));
      expect(duties.every((item: { staff: { id: string } }) => item.staff.id === userId)).toBe(
        true,
      );
    }
    await refused(() => get(dutiesPath, golam), 403);
    await refused(() => get('/me/examinations', student), 403);
  });
});

const cardsPath = `/examinations/exams/${annual}/admit-cards`;
const issue = (...studentIds: string[]) =>
  post(cardsPath, { submissionKey: key(), studentIds }, rafiqul);

describe('admit cards', () => {
  /** One reported incident, raised to the level at which the principal looks at the exam. */
  const atPrincipal = async () => {
    const { summary } = await reported();
    change((all) => {
      all.disciplineCases.find((row) => row.id === summary.id)!.level = 4;
    });
  };
  const decide = async (step: string, body: object) =>
    post(
      `/discipline/clearance/${tahmidId}/${step}`,
      {
        version: data().clearances.find((row) => row.studentId === tahmidId)?.version ?? 0,
        submissionKey: newKey(),
        reason: 'Decided in a meeting',
        ...body,
      },
      mahbub,
    );

  it('are never held back by stars, a review or an open decision', async () => {
    await atPrincipal();
    expect(clearanceOf(data(), tahmidId)).toBe('review_required');
    await ok(decide('review', {}));
    expect(clearanceOf(data(), tahmidId)).toBe('decision_pending');
    const list = await ok(issue(tahmidId));
    expect(list.counts.issued).toBe(7);
  });

  it('are held back by a restriction somebody decided under a policy of the school', async () => {
    const policy = (sample: boolean) =>
      change((all) => {
        for (const revision of all.policies.discipline) {
          revision.discipline!.warnings!.allowRestriction = true;
          revision.demonstration = sample;
        }
      });
    policy(false);
    await atPrincipal();
    await ok(decide('review', {}));
    await ok(decide('decision', { decision: 'restrict' }));
    expect(clearanceOf(data(), tahmidId)).toBe('restricted');
    const no = await refused(() => issue(tahmidId), 422);
    expect(no.body.fields).toEqual({ 'studentIds.0': 'restricted' });
    // A sample policy holds nobody back, whatever was decided under it.
    policy(true);
    expect(clearanceOf(data(), tahmidId)).not.toBe('restricted');
    policy(false);
    // The decision was about the cases of that day. It does not reach over to a new one.
    await reported({ category: 'uniform', description: 'Came without the tie again.' });
    expect(clearanceOf(data(), tahmidId)).not.toBe('restricted');
    await ok(issue(tahmidId));
  });

  it('are issued again after the principal overrides a restriction', async () => {
    change((all) => {
      for (const revision of all.policies.discipline) {
        revision.discipline!.warnings!.allowRestriction = true;
        revision.demonstration = false;
      }
    });
    await atPrincipal();
    await ok(decide('review', {}));
    await ok(decide('decision', { decision: 'restrict' }));
    await ok(decide('override', {}));
    await ok(issue(tahmidId));
  });

  it('are issued to all or to none', async () => {
    const issued = data().admitCards[0]!.studentId;
    const answer = await refused(() => issue(tahmidId, issued, 'std_none'), 422);
    expect(answer.body.fields).toEqual({
      'studentIds.1': 'already_issued',
      'studentIds.2': 'not_eligible',
    });
  });

  it('are printed again with a reason, and keep their number and history', async () => {
    const [card] = data().admitCards;
    const again = (more: object) =>
      post(
        `${cardsPath}/${card!.studentId}/reissue`,
        { submissionKey: key(), issue: 1, reason: 'New room', ...more },
        rafiqul,
      );
    await refused(() => again({ reason: '' }), 422);
    const list = await ok(again({}));
    expect(list.counts.outdated).toBe(1);
    const cards = data().admitCards.filter((row) => row.studentId === card!.studentId);
    expect(cards.map((row) => [row.issue, row.number])).toEqual([
      [1, card!.number],
      [2, card!.number],
    ]);
    await refused(() => again({}), 409);
  });

  it('become outdated when the schedule changes, and stop with the examination', async () => {
    const exam = await examOf(annual);
    const sessions = exam.sessions.map((item, index) =>
      index === 0 ? { ...item, startsAt: '09:30' } : item,
    );
    await ok(
      put(
        `/examinations/exams/${annual}/schedule`,
        { version: exam.summary.version, sessions },
        rafiqul,
      ),
    );
    await ok(examStep(annual, 'schedule/publication', { note: 'Later start' }));
    expect((await ok(get(cardsPath, rafiqul))).counts.outdated).toBe(6);
    await ok(examStep(annual, 'cancellation', { reason: 'Flood' }));
    await refused(() => issue(tahmidId), 409);
    await refused(() => get(cardsPath, golam), 403);
  });
});
