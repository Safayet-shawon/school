// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Notice } from '@/api/types';
import { clock } from '@/mocks/clock';
import { expectToMatch } from './contract-check';
import { read, setUpMockApi, type Caller } from './mock-api';
import { change, data, get, post, put, refused } from './phase-03';
import { ok } from './phase-06';
import {
  deliveries,
  draft,
  farhana,
  key,
  lutfor,
  mahbub,
  moved,
  nasrin,
  noticeOf,
  nurjahan,
  shirin,
  step,
  tahmid,
  words,
} from './phase-13';

setUpMockApi();

const reads = async (id: string, caller: Caller) =>
  ((await read('/notices?pageSize=50', caller)).items as Notice[]).some((row) => row.id === id);

/** Only a new notice carries a key, a change does not. */
const withoutKey = (notice: object) =>
  Object.fromEntries(Object.entries(notice).filter(([name]) => name !== 'submissionKey'));

describe('a notice', () => {
  it('goes from draft to archive, and every answer follows the contract', async () => {
    const created = await post('/communications/notices', words(), nurjahan);
    expectToMatch(created.body, '/communications/notices', 'post', 201);
    const path = `/communications/notices/${created.body.id}`;
    expect(await reads(created.body.id, shirin)).toBe(false);

    const sent = await moved(created.body, 'submit', nurjahan);
    expect(sent.stage).toBe('in_review');
    await refused(() => step(sent, 'approve', nurjahan));
    const back = await moved(sent, 'return', mahbub, 'Say which day.');
    expect(back.stage).toBe('draft');
    const content = withoutKey(words({ important: true }));
    const changed = await put(path, { ...content, version: back.version }, nurjahan);
    expectToMatch(changed.body, '/communications/notices/{noticeId}', 'put', 200);
    const again = await moved(changed.body, 'submit', nurjahan);
    const out = await step(again, 'approve', mahbub);
    expectToMatch(out.body, '/communications/notices/{noticeId}/steps', 'post', 200);
    expect(out.body.stage).toBe('published');
    expect(out.body.history.map((row: { step: string }) => row.step)).toEqual([
      'draft',
      'submit',
      'return',
      'change',
      'submit',
      'approve',
    ]);
    expect(await reads(created.body.id, shirin)).toBe(true);

    await moved(out.body, 'archive', mahbub);
    expect(await reads(created.body.id, shirin)).toBe(false);
  });

  it('needs a second person once it was sent for review', async () => {
    const sent = await moved(await draft(), 'submit');
    expect(sent.may.decide).toBe(false);
    await refused(() => step(sent, 'approve'), 409);
    expect((await moved(sent, 'approve', mahbub)).stage).toBe('published');
  });

  it('waits for its day, and is sent then', async () => {
    const planned = await moved(await draft({ publishOn: '2026-11-19' }), 'publish');
    expect(planned.stage).toBe('scheduled');
    expect((await deliveries(farhana, `sourceId=${planned.id}`)).items).toEqual([]);
    expect(await reads(planned.id, shirin)).toBe(false);
    clock.now = '2026-11-19T09:00:00+06:00';
    expect((await noticeOf(planned.id, farhana)).stage).toBe('published');
    expect(await reads(planned.id, shirin)).toBe(true);
    expect((await deliveries(farhana, `sourceId=${planned.id}`)).items.length).toBeGreaterThan(0);
  });

  it('does not go out in one language or to nobody', async () => {
    const half = await draft({ title: { en: 'Only English', bn: '' } });
    const answer = await refused(() => step(half, 'publish'), 409);
    expect(answer.body.fields).toEqual({ title: 'both_languages' });
    const nobody = await draft({ sectionIds: ['c12-d'] });
    expect(nobody.reach.people).toBe(0);
    const empty = await refused(() => step(nobody, 'publish'), 409);
    expect(empty.body.fields).toEqual({ audience: 'nobody_reached' });
  });

  it('is not changed from an old page', async () => {
    const first = await draft();
    const content = withoutKey(words());
    const path = `/communications/notices/${first.id}`;
    await ok(put(path, { ...content, version: first.version }, farhana));
    await refused(() => put(path, { ...content, version: first.version }, farhana), 409);
  });
});

describe('the people it is for', () => {
  it('are the guardians of the section and nobody else', async () => {
    const out = await moved(await draft({ sectionIds: ['c9-b'] }), 'publish');
    expect(await reads(out.id, shirin)).toBe(true);
    for (const other of [tahmid, nasrin]) expect(await reads(out.id, other)).toBe(false);
    const elsewhere = await moved(
      await draft({ sectionIds: ['c6-a'], title: { en: 'Class 6', bn: 'ষষ্ঠ শ্রেণি' } }),
      'publish',
    );
    const ids = (await deliveries(farhana, `sourceId=${elsewhere.id}`)).items;
    expect(ids).toHaveLength(elsewhere.reach.people);
  });

  it('are the staff of the chosen role', async () => {
    const out = await moved(
      await draft({ audience: 'staff', sectionIds: [], roles: ['principal'] }),
      'publish',
    );
    expect(out.reach.people).toBe(1);
    expect(await reads(out.id, mahbub)).toBe(true);
    expect(await reads(out.id, nasrin)).toBe(false);
  });

  it('cannot lie outside the part an assistant head leads', async () => {
    await refused(() => post('/communications/notices', words(), lutfor), 403);
    await refused(() => post('/communications/notices', words({ sectionIds: [] }), nurjahan), 403);
    await refused(() => post('/communications/reach', reachOf(['c9-b']), lutfor), 403);
    const own = await draft({}, nurjahan);
    expect(own.may.publish).toBe(false);
    await refused(() => step(own, 'publish', nurjahan), 403);
  });

  it('follow the link of a guardian, not a list from before', async () => {
    const out = await moved(await draft(), 'publish');
    change((school) => {
      for (const link of school.guardianLinks) link.status = 'ended' as never;
    });
    expect(await reads(out.id, shirin)).toBe(false);
  });
});
const reachOf = (sectionIds: string[]) => ({
  audience: 'guardians',
  classIds: [],
  sectionIds,
  roles: [],
  channels: ['push'],
});

describe('messages', () => {
  it('are simulated, and sent once however often a page is opened', async () => {
    const out = await moved(await draft({ channels: ['sms', 'email', 'push'] }), 'publish');
    const first = await deliveries(farhana, `sourceId=${out.id}`);
    expectToMatch(first, '/communications/deliveries', 'get', 200);
    expect(first.items.every(({ simulated }) => simulated)).toBe(true);
    expect(first.items).toHaveLength(out.reach.people * 3);
    for (let times = 0; times < 3; times += 1) await noticeOf(out.id, farhana);
    expect((await deliveries(farhana, `sourceId=${out.id}`)).items).toEqual(first.items);
    const ids = data().deliveries.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('are not doubled by pressing twice or by a copy of the notice', async () => {
    const body = words();
    const [one, two] = [
      await post('/communications/notices', body, farhana),
      await post('/communications/notices', body, farhana),
    ];
    expect(two.body.id).toBe(one.body.id);
    await moved(one.body, 'publish');
    await refused(() => step(one.body, 'publish'), 409);
    const same = await draft();
    const answer = await refused(() => step(same, 'publish'), 409);
    expect(answer.body.fields).toEqual({ notice: 'already_sent' });
  });

  it('can be tried again after a failure, and only then', async () => {
    const [failed] = (await deliveries(farhana, 'status=failed')).items;
    const [fine] = (await deliveries(farhana, 'status=delivered')).items;
    const retry = (ids: string[], submissionKey = key(), caller: Caller = farhana) =>
      post('/communications/deliveries/retry', { submissionKey, deliveryIds: ids }, caller);
    await refused(() => retry([fine!.id]), 409);
    await refused(() => retry([failed!.id], key(), nurjahan), 404);
    const once = key();
    const answer = await retry([failed!.id], once);
    expectToMatch(answer.body, '/communications/deliveries/retry', 'post', 200);
    // The same press arriving twice is one attempt.
    expect((await retry([failed!.id], once)).body).toEqual(answer.body);
    const row = data().deliveries.find(({ id }) => id === failed!.id)!;
    expect(row.attempts).toBe(2);
  });

  it('stop for somebody who may no longer read the notice', async () => {
    const [failed] = (await deliveries(farhana, 'status=failed')).items;
    change((school) => {
      const row = school.deliveries.find(({ id }) => id === failed!.id)!;
      const member = school.members.find(({ userId }) => userId === row.userId)!;
      member.status = 'inactive' as never;
    });
    const body = { submissionKey: key(), deliveryIds: [failed!.id] };
    const answer = await ok<object>(post('/communications/deliveries/retry', body, farhana));
    expect(answer).toEqual({ delivered: 0, failed: 0, stopped: 1 });
  });

  it('respect what a person switched off, and the notice stays readable', async () => {
    const settings = await ok<{ version: number }>(get('/me/communication-preferences', shirin));
    expectToMatch(settings, '/me/communication-preferences', 'get', 200);
    const wish = { version: settings.version, sms: false, email: false, push: false };
    await ok(put('/me/communication-preferences', wish, shirin));
    await refused(() => put('/me/communication-preferences', wish, shirin), 409);
    const out = await moved(await draft({ channels: ['sms', 'push'] }), 'publish');
    const rows = data().deliveries.filter(
      (row) => row.sourceId === out.id && row.userId === 'usr_shirin',
    );
    expect(rows.map(({ status, attempts }) => [status, attempts])).toEqual([
      ['off', 0],
      ['off', 0],
    ]);
    expect(await reads(out.id, shirin)).toBe(true);
  });

  it('belong to the school they were sent in', async () => {
    const before = JSON.stringify(data('shapla'));
    await moved(await draft({ audience: 'everyone', sectionIds: [] }), 'publish');
    await deliveries(farhana);
    expect(JSON.stringify(data('shapla'))).toBe(before);
    expect((await get('/communications/notices', { ...mahbub, tenant: 'shapla' })).status).toBe(
      403,
    );
  });
});

describe('the hub', () => {
  it('is closed to teachers and families', async () => {
    for (const caller of [nasrin, shirin, tahmid]) {
      for (const path of ['options', 'notices', 'deliveries', 'notices/ntc_001']) {
        expect((await get(`/communications/${path}`, caller)).status).toBe(403);
      }
      await refused(() => post('/communications/notices', words(), caller), 403);
    }
  });

  it('shows an assistant head the own notices only', async () => {
    const own = await ok<{ items: { id: string }[] }>(get('/communications/notices', nurjahan));
    expect(own.items.map(({ id }) => id)).toEqual(['ntc_review']);
    expect((await get('/communications/notices/ntc_draft', nurjahan)).status).toBe(404);
  });

  it.each(['options', 'notices', 'notices/{noticeId}', 'deliveries'])(
    'answers as the contract says: %s',
    async (path) => {
      const answer = await get(`/communications/${path.replace('{noticeId}', 'ntc_001')}`, mahbub);
      expectToMatch(answer.body, `/communications/${path}`, 'get', 200);
    },
  );
});
