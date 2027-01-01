// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ApprovalCentreItem } from '@/api/types';
import { decide } from '@/sections/leadership/decide';
import { expectToMatch } from './contract-check';
import { call, setUpMockApi, type Caller } from './mock-api';
import { data, get, refused } from './phase-03';
import { centre, farhana, key, lutfor, mahbub, nurjahan } from './phase-13';

setUpMockApi();

/** Sends a decision exactly as the page does, but as the person a test names. */
async function send(item: ApprovalCentreItem, approves: boolean, note: string, caller: Caller) {
  const real = globalThis.fetch;
  let status = 0;
  globalThis.fetch = async (address, init) => {
    const { pathname } = new URL(
      String(address instanceof Request ? address.url : address),
      'http://localhost',
    );
    globalThis.fetch = real;
    const answer = await call(pathname.replace('/api/v1', ''), caller, {
      method: init?.method,
      body: init?.body,
    });
    status = answer.status;
    return answer;
  };
  try {
    const body = await decide(item, approves, note, key());
    return { status, body };
  } catch (error) {
    if (!status) throw error;
    return { status, body: (error as { problem?: unknown }).problem ?? error };
  } finally {
    globalThis.fetch = real;
  }
}
const find = async (kind: string, caller: Caller = mahbub, state = 'pending') =>
  (await centre(caller, `state=${state}`)).items.find((item) => item.kind === kind)!;

describe('the approval centre', () => {
  it('follows the contract, each request included', async () => {
    const page = await get('/approval-centre?pageSize=100', mahbub);
    expectToMatch(page.body, '/approval-centre', 'get', 200);
    const kinds = new Map<string, ApprovalCentreItem>();
    for (const item of page.body.items) kinds.set(`${item.kind}:${item.state}`, item);
    for (const item of kinds.values()) {
      const one = await get(`/approval-centre/${item.kind}/${item.id}`, mahbub);
      expect(one.status).toBe(200);
      expectToMatch(one.body, '/approval-centre/{kind}/{recordId}', 'get', 200);
      expect(one.body.item).toEqual(item);
    }
  });

  it('brings every area together', async () => {
    const { waiting } = await centre(mahbub);
    expect(waiting.map(({ domain }) => domain).sort()).toEqual([
      'assets',
      'attendance',
      'examinations',
      'finance',
      'general',
      'notices',
      'procurement',
      'staff',
    ]);
  });

  it.each([
    'general',
    'marks_register',
    'mark_adjustment',
    'result_correction',
    'attendance_correction',
    'requisition',
    'stock_adjustment',
    'sale_return',
    'concession',
    'refund',
    'staff_leave',
    'staff_correction',
    'asset_disposal',
    'notice',
  ])('sends the decision about a %s to its own area', async (kind) => {
    const { items } = await centre(mahbub, 'state=pending');
    const item = items.find((row) => row.kind === kind && row.mayDecide)!;
    const { status } = await send(item, false, 'Please look at this again.', mahbub);
    expect(status).toBe(200);
    const after = await get(`/approval-centre/${kind}/${item.id}`, mahbub);
    expect(after.body.item.state).toBe('rejected');
    expect(JSON.stringify(after.body)).toContain('Please look at this again.');
  });

  it('keeps one record of a request and not a second', async () => {
    const before = data();
    const item = await find('concession');
    expect((await send(item, true, '', mahbub)).status).toBe(200);
    expect(data().approvals).toEqual(before.approvals);
    const { items } = await centre(mahbub);
    expect(items.filter(({ id }) => id === item.id)).toHaveLength(1);
    expect(items.find(({ id }) => id === item.id)).toMatchObject({ state: 'approved' });
  });

  it('shows what somebody asked for without letting them decide it', async () => {
    const item = await find('result_correction', farhana);
    expect(item).toMatchObject({ mayDecide: false, blocked: 'role' });
    await refused(() => send(item, true, '', farhana), 403);
  });

  it('tells about a decision that was taken in the meantime', async () => {
    const item = await find('refund');
    expect((await send(item, true, '', mahbub)).status).toBe(200);
    await refused(() => send(item, false, 'No.', farhana), 409);
  });
});

describe('an assistant head', () => {
  it('finds requests of the own shift and no money', async () => {
    const morning = await centre(nurjahan);
    expect(new Set(morning.items.map(({ domain }) => domain))).toEqual(
      new Set(['examinations', 'attendance']),
    );
    expect((await centre(lutfor)).items).toEqual([]);
  });

  it('cannot open or decide a request from elsewhere', async () => {
    const correction = await find('attendance_correction');
    expect(
      (await get(`/approval-centre/attendance_correction/${correction.id}`, lutfor)).status,
    ).toBe(404);
    await refused(() => send(correction, true, '', lutfor));
    const refund = await find('refund');
    expect((await get(`/approval-centre/refund/${refund.id}`, nurjahan)).status).toBe(404);
    await refused(() => send(refund, true, '', nurjahan), 403);
  });
});

it('papers under review stay confidential', async () => {
  const everything = JSON.stringify(await centre(mahbub));
  expect(everything).not.toContain('question_paper');
  expect((await get('/approval-centre/question_paper/x', mahbub)).status).toBe(404);
});

it('another school is out of reach', async () => {
  expect((await get('/approval-centre', { ...mahbub, tenant: 'shapla' })).status).toBe(403);
  const ids = new Set((await centre(mahbub)).items.map(({ id }) => id));
  const other = await centre({ ...farhana, tenant: 'meghna' }).catch(() => null);
  for (const item of other?.items ?? []) {
    if (item.kind !== 'general' && item.kind !== 'notice') expect(ids.has(item.id)).toBe(false);
  }
});
