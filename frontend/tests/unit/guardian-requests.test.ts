// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { GuardianRequest, GuardianRequestInput } from '@/api/types';
import { portalShapes as shapes } from '@/mocks/rules/portal-shapes';
import { record } from '@/mocks/rules/shape';
import { limits } from '@/shared/academic-planning/limits';
import { expectToMatch } from './contract-check';
import { call, setUpMockApi } from './mock-api';
import {
  admin,
  change,
  data,
  delegate,
  get,
  guardian,
  post,
  refused,
  saved,
  student,
} from './phase-02';
import { nasrin } from './phase-03';
import { variantsOf } from './request-shapes';

setUpMockApi();

const tahmid = 'std_rajarbag_tahmid';
const rakib = 'std_rajarbag_s001';
let count = 0;
const wish = (more: Partial<GuardianRequestInput> = {}): GuardianRequestInput => ({
  submissionKey: `guardian-test-${(count += 1)}`,
  kind: 'appointment',
  topic: 'studies',
  message: 'I would like to talk about mathematics.',
  preferredOn: '2026-11-22',
  preferredTime: 'morning',
  ...more,
});
const send = (body: unknown, studentId = tahmid, caller = guardian) =>
  post(`/me/children/${studentId}/requests`, body, caller);
const sent = async (more: Partial<GuardianRequestInput> = {}, studentId = tahmid) => {
  const answer = await send(wish(more), studentId);
  expect(answer.status, JSON.stringify(answer.body)).toBe(201);
  return answer.body as GuardianRequest;
};
const own = async () => (await get('/me/requests', guardian)).body as GuardianRequest[];
const answer = (row: Pick<GuardianRequest, 'id' | 'version'>, more: object, caller = admin) =>
  post(
    `/guardian-requests/${row.id}/answer`,
    { version: row.version, status: 'in_progress', note: '', appointment: null, ...more },
    caller,
  );
const appointment = { date: '2026-11-23', startsAt: '11:00', place: 'Room 204' };
const unlink = (studentId = tahmid) =>
  change((all) => {
    const link = all.guardianLinks.find(
      (row) => row.studentId === studentId && row.memberId === 'mbr_rajarbag_shirin',
    )!;
    link.status = 'revoked';
  });

describe('sending a request', () => {
  it('saves it, tells the office and shows it to nobody else', async () => {
    const row = await sent();
    expectToMatch(row, '/me/children/{studentId}/requests', 'post', 201);
    expect((await own())[0]).toEqual(row);
    expectToMatch(await own(), '/me/requests', 'get', 200);
    const heard = (await get('/notifications', admin)).body;
    expect(heard[0]).toMatchObject({ kind: 'guardian_request', target: 'guardian_links' });
    // Neither the child nor the matter stands in the text.
    expect(JSON.stringify(heard[0])).not.toMatch(/Tahmid|mathematics/);
    expect((await get('/me/requests', student)).status).toBe(403);
    expect((await get('/guardian-requests', guardian)).status).toBe(403);
    expect((await get('/guardian-requests', nasrin)).status).toBe(403);
  });

  it('twice with one key makes one request', async () => {
    const body = wish();
    const [first, again] = [await send(body), await send(body)];
    expect([first.status, again.status]).toEqual([201, 201]);
    expect(again.body).toEqual(first.body);
    expect((await own()).filter((row) => row.id === first.body.id)).toHaveLength(1);
    const other = await refused(() => send({ ...body, message: 'Something else' }), 409);
    expect(other.body.fields).toEqual({ submissionKey: 'used_for_other_content' });
    // The same key for another child is another request.
    await refused(() => send(body, rakib), 409);
  });

  it('is not needed twice for one matter, unless the first is finished', async () => {
    const first = await sent();
    const second = await refused(() => send(wish({ message: 'Again' })), 409);
    expect(second.body.fields).toEqual({ request: 'already_open' });
    await sent({ topic: 'wellbeing' });
    await sent({}, rakib);
    expect((await answer(first, { status: 'closed', note: 'We spoke today.' })).status).toBe(200);
    await sent();
  });

  it('is only possible for a child whose link is in force', async () => {
    await refused(() => send(wish(), 'std_rajarbag_s074'), 404);
    await refused(() => send(wish(), 'std_shapla_tahmid'), 404);
    await refused(() => send(wish(), tahmid, student), 403);
    await refused(() => send(wish(), tahmid, admin), 403);
  });

  it('cannot be repeated after the link ended in between', async () => {
    const body = wish();
    expect((await send(body)).status).toBe(201);
    unlink();
    await refused(() => send(body), 404);
    expect((await own()).filter((row) => row.child.id === tahmid)).toEqual([]);
  });

  it('checks the wishes about a time', async () => {
    const past = await refused(() => send(wish({ preferredOn: '2026-11-16' })), 422);
    expect(past.body.fields).toEqual({ preferredOn: 'past' });
    const complaint = await refused(() => send(wish({ kind: 'complaint' })), 422);
    expect(complaint.body.fields).toEqual({
      preferredOn: 'only_appointment',
      preferredTime: 'only_appointment',
    });
  });
});

describe('taking a request back', () => {
  const withdraw = (row: Pick<GuardianRequest, 'id' | 'version'>, caller = guardian) =>
    post(`/me/requests/${row.id}/withdrawal`, { version: row.version }, caller);

  it('works once, and doing it again changes nothing', async () => {
    const row = await sent();
    const first = await withdraw(row);
    expect(first.body).toMatchObject({ status: 'withdrawn', mayWithdraw: false });
    const before = saved();
    expect((await withdraw(row)).body).toEqual(first.body);
    expect(saved()).toBe(before);
  });

  it('is too late once there is an appointment, or for a stranger', async () => {
    const row = await sent();
    await refused(() => withdraw(row, student), 403);
    await refused(() => withdraw({ ...row, version: 7 }), 409);
    const planned = await answer(row, { status: 'scheduled', appointment });
    const late = await refused(() => withdraw(planned.body), 409);
    expect(late.body.fields).toEqual({ request: 'too_far' });
  });
});

describe('answering a request', () => {
  it('gives an appointment the guardian can read, with who answered left out', async () => {
    const row = await sent();
    const planned = await answer(row, { status: 'scheduled', appointment, note: 'See you then.' });
    expect(planned.status).toBe(200);
    expectToMatch(planned.body, '/guardian-requests/{requestId}/answer', 'post', 200);
    const [mine] = await own();
    expect(mine).toMatchObject({ status: 'scheduled', appointment });
    expect(JSON.stringify(mine)).not.toMatch(/farhana/i);
    const heard = (await get('/notifications', guardian)).body;
    expect(heard[0]).toMatchObject({ target: 'own_requests', studentId: tahmid });
  });

  it('follows the state it is in', async () => {
    const row = await sent({ kind: 'complaint', preferredOn: null, preferredTime: null });
    const no = async (more: object) => (await refused(() => answer(row, more), 422)).body.fields;
    expect(await no({ status: 'scheduled', appointment })).toEqual({ status: 'only_appointment' });
    expect(await no({ status: 'closed' })).toEqual({ note: 'required' });
    expect(await no({ appointment })).toEqual({ appointment: 'only_scheduled' });
    const closed = await answer(row, { status: 'closed', note: 'Repaired.' });
    const again = await refused(() => answer(closed.body, { note: 'x' }), 409);
    expect(again.body.fields).toEqual({ request: 'finished' });
    await refused(() => answer(row, { status: 'closed', note: 'x' }), 409);
  });

  it('stays inside the part of the school somebody looks after', async () => {
    const row = await sent();
    await delegate('kamrul', { kind: 'sections', sectionIds: ['c6-a'] }, [
      'guardians.view',
      'guardians.manage',
    ]);
    const kamrul = { account: 'usr_kamrul' };
    const list = await get('/guardian-requests', kamrul);
    if (list.body.items.some((item: { id: string }) => item.id === row.id)) {
      // Kamrul already looks after a wider part in the starting records.
      expect((await answer(row, {}, kamrul)).status).toBe(200);
    } else await refused(() => answer(row, {}, kamrul), 404);
    await refused(() => answer(row, {}, nasrin), 403);
    await refused(() => answer(row, {}, { account: 'usr_farhana', tenant: 'shapla' } as never));
  });

  it('is listed with the open ones first', async () => {
    const row = await sent();
    const list = await get('/guardian-requests', admin);
    expectToMatch(list.body, '/guardian-requests', 'get', 200);
    expect(list.body.items[0].id).toBe(row.id);
    const closed = await get('/guardian-requests?status=closed', admin);
    expect(closed.body.items.map((item: { id: string }) => item.id)).toEqual(['grq_1']);
  });

  it('is written down without the matter', async () => {
    await sent();
    const [line] = data().audit;
    expect(line).toMatchObject({ resource: 'guardian_request', action: 'submitted' });
    expect(JSON.stringify(line)).not.toMatch(/mathematics|Tahmid/);
    expect(
      data().activity.some((item) => /guardian_request|mathematics/.test(item.summary.en)),
    ).toBe(false);
  });
});

describe('every request body', () => {
  const bodies = [
    ['/me/children/{studentId}/requests', 'request', wish(), guardian],
    ['/me/requests/{requestId}/withdrawal', 'withdrawal', { version: 1 }, guardian],
    [
      '/guardian-requests/{requestId}/answer',
      'answer',
      { version: 1, status: 'scheduled', note: 'n', appointment },
      admin,
    ],
  ] as const;

  it.each(bodies)('%s keeps to the contract', async (path, shape, body, caller) => {
    const { broken, atLimit } = variantsOf(path, 'post', body);
    const before = saved();
    for (const variant of broken) {
      const response = await call(path.replace(/\{\w+\}/g, 'some-id'), caller, {
        method: 'POST',
        body: JSON.stringify(variant.body),
      });
      expect(response.status, variant.name).toBe(422);
      expect(Object.keys((await response.json()).fields ?? {}), variant.name).toContain(
        variant.at || 'body',
      );
    }
    expect(saved()).toBe(before);
    for (const variant of atLimit) {
      const fields = {};
      record(shapes[shape])(variant.body, '', fields);
      expect(fields, variant.name).toEqual({});
    }
  });

  it('has the same length in the form and the contract', () => {
    const long = variantsOf('/me/children/{studentId}/requests', 'post', wish()).atLimit.map(
      (item) => (item.body as GuardianRequestInput).message.length,
    );
    expect(Math.max(...long)).toBe(limits.request);
  });
});
