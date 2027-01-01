// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type {
  AssetDisposal,
  AssetMaintenance,
  AssetOverview,
  AssetVerification,
} from '@/api/types';
import { setUpMockApi } from './mock-api';
import { bought, storeAgrees } from './phase-09';
import * as p from './phase-11';

setUpMockApi();
const { farhana, get, head, key, nasrin, ok, post, roksana, seeded, taka } = p;

describe('goods from the store', () => {
  it('become one asset for each unit, and together cost what the store handed out', async () => {
    // Two purchases at two prices, each from the request to the approved invoice.
    const { order } = await bought('EQ-MIC-01', 2, 14_533);
    await bought('EQ-MIC-01', 1, 14_538);
    const source = await p.handOut(3, order.location.id);
    expect(source.valueMinor! % 3).not.toBe(0);
    expect(source.purchase).not.toBeNull();
    const first = await p.register(source.id, [2]);
    const rest = await p.register(source.id, [1, 3]);
    const made = [...first.assets, ...rest.assets];
    expect(new Set(made.map((row) => row.id)).size).toBe(3);
    expect(new Set(made.map((row) => row.tag)).size).toBe(3);
    const all = await Promise.all(made.map(({ id }) => p.detail(id)));
    const costs = all.map((row) => row.asset.costMinor!);
    expect(costs.every((cost) => Number.isInteger(cost))).toBe(true);
    expect(costs.reduce((sum, cost) => sum + cost, 0)).toBe(source.valueMinor);
    const { origin, asset } = await p.detail(made[0]!.id);
    expect(asset.method).toBe('procurement');
    expect(origin).toMatchObject({ unit: 2, units: 3, issue: { number: source.issue.number } });
  });

  it('can be registered only once, whoever tries and however often', async () => {
    const source = await p.handOut(2);
    await p.register(source.id, [1]);
    const count = p.store().records.length;
    for (const [units, status, fields] of [
      [[1], 409, { 'units.0.unit': 'already_registered' }],
      [[2, 2], 422, { 'units.1.unit': 'twice' }],
      [[3], 422, { 'units.0.unit': 'above_issued' }],
    ] as const) {
      const body = await p.registration(source.id, [...units]);
      const answer = await post('/assets/registrations', body, roksana);
      expect([answer.status, answer.body.fields]).toEqual([status, fields]);
    }
    expect(p.store().records).toHaveLength(count);
    // The same request sent twice gives the same answer and no second asset.
    const again = await p.registration(source.id, [2]);
    const one = await ok(post('/assets/registrations', again, roksana), 201);
    const two = await ok(post('/assets/registrations', again, roksana), 201);
    expect(two.assets[0].id).toBe(one.assets[0].id);
    expect(p.store().records).toHaveLength(count + 1);
  });

  it('leave the stock and the books exactly as they were', async () => {
    const source = await p.handOut(2);
    const { inventory, journals } = structuredClone(p.records());
    const { assets } = await p.register(source.id, [1, 2]);
    const job: AssetMaintenance = await ok(
      p.plan(assets[0]!.id, { estimatedCostMinor: taka(900) }),
      201,
    );
    const running = await ok(p.onJob(job, 'start', { provider: 'Workshop' }));
    await ok(
      p.onJob(running, 'completion', {
        completedOn: (await ok(get('/assets/overview', roksana))).today,
        result: 'New lamp',
        condition: 'good',
        costMinor: taka(850),
      }),
    );
    expect(p.records().inventory).toEqual(inventory);
    expect(p.records().journals).toEqual(journals);
    await storeAgrees();
  });
});

describe('what the school already owned', () => {
  it('is registered by hand with its source, its next tag and a line in both histories', async () => {
    const audits = p.records().audit.length;
    const asset = await p.shelf();
    expect(asset.tag).toMatch(/^RPL-/);
    const { origin, events } = await p.detail(asset.id);
    expect(origin).toMatchObject({ issue: null, purchase: null, note: 'Old asset book, page 12' });
    expect(events.map((row) => row.kind)).toEqual(['registered']);
    expect(p.records().audit).toHaveLength(audits + 1);
  });

  it.each([
    [{ provenance: '' }, { provenance: 'required' }],
    [{ acquiredOn: '2030-01-01' }, { acquiredOn: 'future' }],
    [{ categoryId: 'nothing' }, { categoryId: 'unknown' }],
    [{ campusId: 'nothing' }, { campusId: 'unknown' }],
    [{ tag: 'no spaces!' }, { tag: 'tag_format' }],
    [{ warrantyUntil: '2019-01-01' }, { warrantyUntil: 'before_purchase' }],
  ])('is refused with %j', async (more, fields) => {
    const count = p.store().records.length;
    const answer = await post('/assets/records', await p.byHand(more), roksana);
    expect([answer.status, answer.body.fields]).toEqual([422, fields]);
    expect(p.store().records).toHaveLength(count);
  });

  it('never gets a tag that is in use, in any writing', async () => {
    const { tag } = await p.shelf();
    const answer = await post(
      '/assets/records',
      await p.byHand({ tag: tag.toLowerCase() }),
      roksana,
    );
    expect(answer.body.fields).toEqual({ tag: 'duplicate' });
  });
});

describe('custody', () => {
  it('belongs to one custodian at a time and keeps everyone before', async () => {
    const { id } = await p.shelf();
    await ok(p.assign(id, p.person('nasrin')));
    const second = await p.assign(id, p.team('ict'));
    expect(second.status).toBe(409);
    expect((await p.detail(id)).custodies).toHaveLength(1);
    const moved = await p.done(id, 'transfer', {
      ...(await p.spot()),
      custodian: p.team('ict'),
      reason: 'The ICT room needs it',
    });
    expect(moved.custodies).toHaveLength(2);
    expect(moved.custodies.filter((row) => row.endedAt === null)).toHaveLength(1);
    const back = await p.done(id, 'return', {
      ...(await p.spot()),
      condition: 'fair',
      note: 'A scratch',
    });
    expect(back.asset).toMatchObject({ custody: null, status: 'available', condition: 'fair' });
    expect(
      (await p.step(id, 'return', { ...(await p.spot()), condition: 'good', note: '' })).status,
    ).toBe(409);
  });

  it('is confirmed by the custodian, and shows them only their own assets', async () => {
    const { id } = await p.shelf();
    await ok(p.assign(id, p.person('nasrin')));
    const { items } = await ok(get('/assets/mine', nasrin));
    const mine = items.find((row: { id: string }) => row.id === id);
    expect(mine).toMatchObject({ acknowledgedAt: null });
    expect(JSON.stringify(items)).not.toMatch(/cost|salary|phone/i);
    const body = { version: mine.version, submissionKey: key() };
    const other = await post(`/assets/mine/${id}/acknowledgment`, body, { account: 'usr_sadia' });
    expect(other.status).toBe(404);
    await ok(post(`/assets/mine/${id}/acknowledgment`, body, nasrin));
    expect((await p.detail(id)).custodies[0]!.acknowledgedAt).not.toBeNull();
  });

  it('cannot start for somebody unknown, with two custodians, or for a damaged asset', async () => {
    const { id } = await p.shelf();
    for (const target of [
      { kind: 'person', custodianId: 'mbr_shapla_nobody', department: null },
      { kind: 'person', custodianId: p.member('tahmid'), department: null },
      { kind: 'department', custodianId: p.member('nasrin'), department: 'ict' },
    ]) {
      expect((await p.assign(id, target)).status).toBe(422);
    }
    expect((await p.assign(seeded('filter'), p.team('ict'))).status).toBe(409);
    expect((await p.assign(seeded('tablet'), p.team('ict'))).status).toBe(409);
  });
});

describe('versions and keys', () => {
  it('refuse an old version and never do the same step twice', async () => {
    const { id, version } = await p.shelf();
    const body = {
      version,
      submissionKey: key(),
      custodian: p.person('nasrin'),
      purpose: '',
      expectedReturnOn: null,
    };
    const path = `/assets/records/${id}/assignment`;
    await ok(post(path, body, roksana));
    await ok(post(path, body, roksana));
    expect((await p.detail(id)).custodies).toHaveLength(1);
    const stale = await post(
      `/assets/records/${id}/incidents`,
      {
        version,
        submissionKey: key(),
        kind: 'damage',
        happenedOn: '2026-11-01',
        description: 'd',
      },
      roksana,
    );
    expect([stale.status, stale.body.code]).toEqual([409, 'stale_record']);
  });
});

describe('maintenance', () => {
  it('goes from a fault to a finished repair and plans the next service by itself', async () => {
    const { id } = await p.shelf();
    const today = (await ok(get('/assets/overview', roksana))).today;
    const job: AssetMaintenance = await ok(
      p.plan(id, { kind: 'preventive', dueOn: today, repeatMonths: 6 }),
      201,
    );
    expect(
      (
        await p.onJob(job, 'completion', {
          completedOn: today,
          result: 'x',
          condition: 'good',
          costMinor: null,
        })
      ).status,
    ).toBe(409);
    const running = await ok(p.onJob(job, 'start', { provider: 'Workshop' }));
    expect((await p.detail(id)).asset.status).toBe('maintenance');
    expect((await p.assign(id, p.team('ict'))).status).toBe(409);
    await ok(
      p.onJob(running, 'completion', {
        completedOn: today,
        result: 'Cleaned',
        condition: 'good',
        costMinor: taka(300),
      }),
    );
    const after = await p.detail(id);
    expect(after.asset.status).toBe('available');
    expect(after.maintenance.map((row) => row.status).sort()).toEqual(['completed', 'scheduled']);
  });
});

describe('a physical check', () => {
  it('finds differences, changes nothing by itself and is closed by decisions', async () => {
    const room = p.records().rooms.find((row) => row.id.includes('304'))!;
    const a = await p.shelf({ roomId: room.id, campusId: room.campusId });
    const b = await p.shelf({ roomId: room.id, campusId: room.campusId });
    const check: AssetVerification = await ok(
      p.startCheck({ roomId: room.id, campusId: room.campusId }),
      201,
    );
    expect((await p.startCheck({ roomId: room.id, campusId: room.campusId })).status).not.toBe(201);
    const version = async () => (await p.checkOf(check.id)).version;
    const finish = async () => p.onCheck(check.id, 'finish', { version: await version() });
    expect((await finish()).body.fields ?? (await finish()).status).toBeTruthy();
    for (const line of (await p.linesOf(check.id)).items) {
      const finding =
        line.asset.id === a.id ? 'missing' : line.asset.id === b.id ? 'damaged' : 'found';
      await ok(
        p.onCheck(check.id, 'findings', {
          version: line.version,
          assetId: line.asset.id,
          finding,
          note: finding === 'damaged' ? 'A bent leg' : '',
        }),
      );
    }
    expect((await p.detail(a.id)).asset.status).toBe('available');
    await ok(finish());
    expect(await p.checkOf(check.id)).toMatchObject({ status: 'review', unresolved: 2 });
    const settle = async (assetId: string, resolution: string) => {
      const line = (await p.linesOf(check.id)).items.find((row) => row.asset.id === assetId)!;
      return p.onCheck(check.id, 'resolutions', {
        version: line.version,
        assetId,
        resolution,
        note: 'Looked again',
      });
    };
    expect((await settle(a.id, 'no_damage')).status).toBe(422);
    await ok(settle(a.id, 'confirm_missing'));
    await ok(settle(b.id, 'confirm_damaged'));
    expect(await p.checkOf(check.id)).toMatchObject({ status: 'closed', unresolved: 0 });
    expect((await p.detail(a.id)).asset.status).toBe('missing');
    expect((await p.detail(b.id)).asset.status).toBe('damaged');
  });
});

describe('disposal', () => {
  const decide = (row: AssetDisposal, decision: string, caller: object) =>
    p.onDisposal(row, 'decision', { decision, note: 'Checked' }, caller);

  it('needs a second person, and keeps the asset and its history', async () => {
    const { id } = await p.shelf();
    const asked: AssetDisposal = await ok(p.askDisposal(id), 201);
    expect((await p.askDisposal(id)).status).toBe(409);
    expect((await p.assign(id, p.team('ict'))).status).toBe(409);
    expect((await p.onDisposal(asked, 'completion', { reason: 'Sold' })).status).toBe(409);
    const approved = await ok(decide(asked, 'approved', head));
    await ok(p.onDisposal(approved, 'completion', { reason: 'Given to a dealer' }));
    const after = await p.detail(id);
    expect(after.asset.status).toBe('disposed');
    expect(after.may).toEqual([]);
    expect(after.events.map((row) => row.kind)).toContain('registered');
    expect((await p.assign(id, p.team('ict'))).status).toBe(409);
    expect((await p.list()).items.some((row) => row.id === id)).toBe(false);
    expect((await p.list('status=disposed')).items.some((row) => row.id === id)).toBe(true);
  });

  it('is never approved by whoever asked for it', async () => {
    const { id } = await p.shelf();
    const asked: AssetDisposal = await ok(p.askDisposal(id, {}, farhana), 201);
    expect(asked.may).not.toContain('decide');
    const own = await decide(asked, 'approved', farhana);
    expect([own.status, own.body.fields]).toEqual([409, { decision: 'self' }]);
    expect((await p.detail(id)).disposals[0]!.status).toBe('requested');
    await ok(decide(asked, 'rejected', head));
    expect((await p.detail(id)).asset.status).toBe('available');
  });

  it('waits for custody and work to end', async () => {
    const { id } = await p.shelf();
    await ok(p.assign(id, p.team('ict')));
    expect((await p.askDisposal(id)).status).toBe(409);
    expect((await p.askDisposal(seeded('copier'))).status).toBe(409);
    const missing = await p.askDisposal(seeded('tablet'), { method: 'sale' });
    expect(missing.body.fields).toEqual({ method: 'write_off_only' });
  });
});

describe('the overview', () => {
  it('counts exactly what the register shows', async () => {
    const overview: AssetOverview = await ok(get('/assets/overview', roksana));
    const total = async (query: string) => (await p.list(query)).pageInfo.total;
    expect(overview.registered).toBe(await total(''));
    expect(overview.inUse).toBe(await total('status=in_use'));
    expect(overview.available).toBe(await total('status=available'));
    expect(overview.maintenance).toBe(await total('status=maintenance'));
    expect(overview.damaged).toBe(await total('status=damaged'));
    expect(overview.missing).toBe(await total('status=missing'));
    expect(overview.assigned).toBe(await total('custody=assigned'));
    expect(overview.unassigned).toBe(await total('custody=unassigned'));
    expect(overview.verificationDue).toBe(await total('verification=due'));
    const { items } = await p.list();
    expect(overview.values!.costMinor).toBe(
      items.reduce((sum, row) => sum + (row.costMinor ?? 0), 0),
    );
    for (const [groups, filter] of [
      [overview.byCategory, 'categoryId'],
      [overview.byDepartment, 'department'],
      [overview.byCampus, 'campusId'],
    ] as const) {
      for (const group of groups) {
        expect(group.assets, `${filter} ${group.id}`).toBe(await total(`${filter}=${group.id}`));
      }
    }
  });
});
