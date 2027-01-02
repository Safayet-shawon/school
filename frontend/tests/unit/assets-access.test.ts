// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppNotification, AssetExportRequest, FinanceExport, Permission } from '@/api/types';
import { changeDataset } from '@/mocks/data/store';
import { call, openModule, setUpMockApi, testBrowser, type Caller } from './mock-api';
import { changesNothing } from './phase-09';
import * as p from './phase-11';

setUpMockApi();
const { farhana, get, key, nasrin, ok, post, roksana, seeded } = p;

const reads = [
  '/assets/overview',
  '/assets/setup',
  '/assets/custodians',
  '/assets/sources',
  '/assets/records',
  `/assets/records/${seeded('copier')}`,
  '/assets/events',
  '/assets/maintenance',
  '/assets/verifications',
  '/assets/disposals',
];
const meghna = (person: string) => ({ account: `usr_${person}`, tenant: 'meghna' });

/** Gives somebody of a school with two campuses some permissions for one of them. */
const onlyAt = (campusId: string, permissions: Permission[]): Caller => {
  const caller = { account: 'usr_farhana', tenant: 'meghna' };
  changeDataset(testBrowser, 'meghna', (data) => {
    const row = data.assignments.find(
      (item) => item.memberId === 'mbr_meghna_farhana' && !item.revokedAt,
    )!;
    data.assignments = data.assignments.filter((item) => item.memberId !== 'mbr_meghna_farhana');
    data.assignments.push({
      ...row,
      role: 'delegated_admin',
      scope: { kind: 'campus', campusId },
      delegation: { grantedBy: 'usr_meghna_mahbub', permissions, endsOn: '2026-12-31' },
    });
  });
  return caller;
};

describe('the register of assets', () => {
  it.each(reads)('%s is closed to everybody without the permission', async (path) => {
    expect((await call(path)).status).toBe(401);
    for (const person of ['nasrin', 'tahmid', 'shirin', 'selina', 'anis', 'jahangir']) {
      const { status } = await call(path, { account: `usr_${person}` });
      expect(status, person).toBe(403);
    }
  });

  it('never shows an asset of another school', async () => {
    const other = { account: 'usr_farhana', tenant: 'meghna' };
    // Its plan has no campus services.
    expect((await call('/assets/records', other)).status).toBe(403);
    openModule('meghna', 'campus');
    expect((await call(`/assets/records/${seeded('copier')}`, other)).status).toBe(404);
    const { items } = await p.list('', other);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((row) => row.id.startsWith('ast_meghna_'))).toBe(true);
    const moved = await post(
      `/assets/records/${seeded('copier')}/documents`,
      { version: 1, submissionKey: key(), title: 't', kind: 'other', reference: 'r' },
      other,
    );
    expect(moved.status).toBe(404);
  });

  it('opens nothing of the stores, the suppliers, the accounts or the staff', async () => {
    for (const path of [
      '/inventory/items',
      '/inventory/asset-references',
      '/procurement/suppliers',
      '/procurement/invoices',
      '/finance/accounts',
      '/hr/employees',
    ]) {
      expect([path, (await call(path, roksana)).status]).toEqual([path, 403]);
    }
    const custodians = await ok(get('/assets/custodians?pageSize=100', roksana));
    for (const row of custodians.items) {
      expect(Object.keys(row).sort()).toEqual(['id', 'name', 'title']);
    }
  });
});

describe('someone who looks after one campus', () => {
  beforeEach(() => openModule('meghna', 'campus'));
  const all: Permission[] = [
    'assets.view',
    'assets.manage',
    'assets.assign',
    'assets.export',
    'assets.costs',
  ];
  const campuses = () => call('/assets/setup', meghna('farhana')).then((answer) => answer.json());

  it('reaches the assets there, and the others neither in lists nor in sums', async () => {
    const everything = await p.list('', meghna('farhana'));
    const north = everything.items.find((row) => row.id === seeded('north-freezer', 'meghna'))!;
    const own = onlyAt(north.place.campus.id, all);
    const { items, pageInfo } = await p.list('', own);
    expect(items.map((row) => row.id)).toEqual([north.id]);
    expect(pageInfo.total).toBe(1);
    const overview = await ok(get('/assets/overview', own));
    expect(overview.registered).toBe(1);
    expect(overview.byCampus).toHaveLength(1);
    expect(
      overview.recent.every((row: { asset: { id: string } }) => row.asset.id === north.id),
    ).toBe(true);
    const hidden = everything.items.find((row) => row.place.campus.id !== north.place.campus.id)!;
    expect((await call(`/assets/records/${hidden.id}`, own)).status).toBe(404);
    expect((await p.list(`q=${hidden.tag}`, own)).items).toEqual([]);
    const events = await ok(get(`/assets/events?q=${hidden.tag}`, own));
    expect(events.items).toEqual([]);
    const file: FinanceExport = await ok(
      post('/assets/exports', { report: 'register', filters: {} }, own),
    );
    expect(file.rows).toHaveLength(1);
  });

  it('cannot move an asset out of reach, nor use what belongs to the whole school', async () => {
    const setup = await campuses();
    const all_ = await p.list('', meghna('farhana'));
    const north = all_.items.find((row) => row.id === seeded('north-freezer', 'meghna'))!;
    const other = setup.campuses.find((row: { id: string }) => row.id !== north.place.campus.id);
    const own = onlyAt(north.place.campus.id, all);
    const answer = await post(
      `/assets/records/${north.id}/transfer`,
      {
        version: north.version,
        submissionKey: key(),
        campusId: other.id,
        roomId: null,
        place: '',
        custodian: null,
        reason: 'Nobody knows',
      },
      own,
    );
    expect([answer.status, answer.body.fields]).toEqual([422, { campusId: 'unknown' }]);
    expect((await call('/assets/sources', own)).status).toBe(403);
  });

  it('sees no amount anywhere without the permission for costs', async () => {
    const everything = await p.list('', meghna('farhana'));
    const { campus } = everything.items[0]!.place;
    const own = onlyAt(campus.id, ['assets.view', 'assets.export', 'assets.maintain']);
    const { items } = await p.list('', own);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((row) => row.costMinor === null)).toBe(true);
    const overview = await ok(get('/assets/overview', own));
    expect(overview.values).toBeNull();
    expect(JSON.stringify(overview)).not.toMatch(/(cost|Value)Minor":\d/i);
    const one = await p.detail(items[0]!.id, own);
    expect(one).toMatchObject({ costVisible: false, estimate: null });
    expect((await call('/assets/records?sort=value', own)).status).toBe(403);
    const file: FinanceExport = await ok(
      post('/assets/exports', { report: 'register', filters: {} }, own),
    );
    expect(file.columns.some(({ en }) => /cost|value/i.test(en))).toBe(false);
    const planned = await p.plan(items[0]!.id, { estimatedCostMinor: 100 }, own);
    expect(planned.body.fields).toEqual({ estimatedCostMinor: 'cost_hidden' });
  });
});

describe('notifications', () => {
  it('about a disposal reach those who decide and nobody else', async () => {
    const { id } = await p.shelf();
    await ok(p.askDisposal(id), 201);
    const about = async (caller: Caller) => {
      const rows: AppNotification[] = await ok(get('/notifications', caller));
      return rows.filter((row) => row.target === 'asset_disposals').length;
    };
    const before = await about(nasrin);
    expect(before).toBe(0);
    expect(await about(farhana)).toBeGreaterThan(0);
  });
});

describe('an export', () => {
  const save = (body: object, caller: Caller = farhana) => post('/assets/exports', body, caller);

  it('is noted, and refused without the permission or with an unknown filter', async () => {
    await changesNothing(async () => {
      expect((await save({ report: 'register', filters: {} }, nasrin)).status).toBe(403);
      expect((await save({ report: 'register', filters: { nothing: 'x' } })).status).toBe(422);
      expect((await save({ report: 'salaries', filters: {} })).status).toBe(422);
    });
    const audits = p.records().audit.length;
    for (const report of [
      'register',
      'custody',
      'maintenance',
      'verification',
      'disposals',
      'history',
    ] satisfies AssetExportRequest['report'][]) {
      const file: FinanceExport = await ok(save({ report, filters: {} }));
      expect(file.rows.length, report).toBeGreaterThan(0);
      expect(file.rows.every((row) => row.length === file.columns.length)).toBe(true);
    }
    expect(p.records().audit).toHaveLength(audits + 6);
  });

  it('keeps a name that looks like a formula as a name', async () => {
    const { csvOf } = await import('@/shared/records/csv');
    const asset = await p.shelf({ name: { en: '=1+1', bn: '=1+1' }, serialNumber: '@SUM(A1)' });
    const file: FinanceExport = await ok(save({ report: 'register', filters: { q: asset.tag } }));
    const text = csvOf([file.columns.map(({ en }) => en), ...file.rows]);
    expect(text).not.toMatch(/(^|,|"|\n)[=@+]/);
  });
});

describe('a list', () => {
  it.each([
    'page=0',
    'page=x',
    'pageSize=101',
    'pageSize=-1',
    'status=gone',
    'sort=secret',
    'department=kitchen',
    'nothing=1',
  ])('never answers more or less than asked for %s', async (query) => {
    const { status } = await call(`/assets/records?${query}`, roksana);
    // The same rule as for every other list of this API.
    const same = await call(`/inventory/items?${query}`, { account: 'usr_selina' });
    expect(status).toBe(query.startsWith('page') || query === 'nothing=1' ? same.status : 422);
  });
});
