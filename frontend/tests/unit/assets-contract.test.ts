// @vitest-environment node
import { describe, expect, it } from 'vitest';
import bn from '../../messages/assets/bn.json';
import en from '../../messages/assets/en.json';
import { barsOf } from '@/platform/assets/code39';
import { addMonths, estimateOf, monthsBetween, unitCost } from '@/platform/assets/value';
import { expectToMatch } from './contract-check';
import { call, setUpMockApi } from './mock-api';
import * as p from './phase-11';

setUpMockApi();
const { farhana, key, nasrin, post, put, roksana, seeded } = p;

describe('every answer about assets follows the contract', () => {
  const check = 'verifications/{verificationId}';
  it.each([
    ['/assets/overview', '/assets/overview'],
    ['/assets/setup', '/assets/setup'],
    ['/assets/custodians?q=nasrin', '/assets/custodians'],
    ['/assets/sources', '/assets/sources'],
    ['/assets/records?pageSize=100&sort=value', '/assets/records'],
    [`/assets/records/${seeded('copier')}`, '/assets/records/{assetId}'],
    [`/assets/records/${seeded('monitor')}`, '/assets/records/{assetId}'],
    [`/assets/records/${seeded('tablet')}`, '/assets/records/{assetId}'],
    ['/assets/events?pageSize=100', '/assets/events'],
    ['/assets/maintenance?pageSize=100', '/assets/maintenance'],
    ['/assets/verifications', '/assets/verifications'],
    ['/assets/disposals', '/assets/disposals'],
  ])('GET %s', async (url, path) => {
    const response = await call(url, roksana);
    expect(response.status).toBe(200);
    expectToMatch(await response.json(), path, 'get', 200);
  });

  it('GET one check, its lines, one disposal and somebody’s own assets', async () => {
    const { verifications, disposals } = p.store();
    for (const { id } of verifications) {
      expectToMatch(await p.checkOf(id), `/assets/${check}`, 'get', 200);
      expectToMatch(await p.linesOf(id), `/assets/${check}/lines`, 'get', 200);
    }
    const one = await p.read(`/assets/disposals/${disposals[0]!.id}`, farhana);
    expectToMatch(one, '/assets/disposals/{disposalId}', 'get', 200);
    expectToMatch(await p.read('/assets/mine', nasrin), '/assets/mine', 'get', 200);
  });

  it('each kind of change', async () => {
    const match = (body: unknown, path: string, method = 'post', status = 200) =>
      expectToMatch(body, path, method, status);
    const source = await p.handOut(2);
    match(await p.register(source.id, [1]), '/assets/registrations', 'post', 201);
    const made = await post('/assets/records', await p.byHand(), roksana);
    match(made.body, '/assets/records', 'post', 201);
    const { id } = made.body.asset;
    for (const [path, body] of [
      ['cost', { costMinor: 5_000, reason: 'Found the bill' }],
      ['documents', { title: 'Bill', kind: 'invoice', reference: 'File 3' }],
      ['assignment', { custodian: p.person('nasrin'), purpose: '', expectedReturnOn: null }],
      ['return', { ...(await p.spot()), condition: 'good', note: '' }],
      ['transfer', { ...(await p.spot()), place: 'Hall', custodian: null, reason: 'More room' }],
      ['incidents', { kind: 'loss', happenedOn: '2026-11-16', description: 'Not in its place' }],
      ['recovery', { ...(await p.spot()), condition: 'good', note: 'Behind a door' }],
    ] as const) {
      match(await p.done(id, path, body), `/assets/records/{assetId}/${path}`);
    }
    const { asset } = await p.detail(id);
    const edited = await put(
      `/assets/records/${id}`,
      {
        version: asset.version,
        submissionKey: key(),
        name: asset.name,
        description: 'Grey',
        categoryId: asset.category.id,
        serialNumber: '',
        manufacturer: '',
        model: '',
        department: 'science',
        warrantyUntil: null,
        reason: 'Used by another department',
      },
      roksana,
    );
    expect(edited.status).toBe(200);
    match(await edited.json(), '/assets/records/{assetId}', 'put');
    const job = (await p.plan(id)).body;
    match(job, '/assets/maintenance', 'post', 201);
    const closed = await p.onJob(job, 'cancellation', { reason: 'It works again' });
    match(closed.body, '/assets/maintenance/{jobId}/cancellation');
    const asked = (await p.askDisposal(id)).body;
    match(asked, '/assets/disposals', 'post', 201);
    const left = await p.onDisposal(asked, 'cancellation', { reason: 'We keep it' });
    match(left.body, '/assets/disposals/{disposalId}/cancellation');
    const file = await post('/assets/exports', { report: 'history', filters: {} }, farhana);
    match(file.body, '/assets/exports');
  });
});

describe('settings', () => {
  it('give new tags another start, and leave the ones that exist', async () => {
    const before = (await p.list()).items.map((row) => row.tag);
    const { settings } = await p.setup();
    const body = { version: settings.version, submissionKey: key(), verifyEveryMonths: 6 };
    expect((await put('/assets/settings', { ...body, tagPrefix: 'a b' }, roksana)).status).toBe(
      422,
    );
    const saved = await put('/assets/settings', { ...body, tagPrefix: 'NEW' }, roksana);
    expect(saved.status).toBe(200);
    expectToMatch(await saved.json(), '/assets/settings', 'put', 200);
    expect((await p.shelf()).tag).toMatch(/^NEW-/);
    expect((await p.list()).items.map((row) => row.tag)).toEqual(expect.arrayContaining(before));
  });

  it('keep a category that assets still use', async () => {
    const { categories } = await p.setup();
    const row = categories.find((item) => item.assets > 0)!;
    const answer = await put(
      `/assets/categories/${row.id}`,
      {
        version: row.version,
        submissionKey: key(),
        name: row.name,
        usefulLifeMonths: 24,
        residualPercent: 0,
        status: 'archived',
      },
      roksana,
    );
    expect(answer.status).toBe(409);
  });
});

describe('the value of an asset', () => {
  it('splits every line into whole poisha that add up', () => {
    for (const [value, units] of [
      [1_000_000, 3],
      [1, 7],
      [0, 4],
      [9_999_999_999, 11],
      [145_333, 1],
    ] as const) {
      const parts = Array.from({ length: units }, (_, index) => unitCost(value, units, index + 1));
      expect(parts.every((part) => Number.isInteger(part) && part >= 0)).toBe(true);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(value);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });

  it('falls in a straight line to the residual value and stays there', () => {
    const of = (on: string) =>
      estimateOf({
        costMinor: 1_000_001,
        acquiredOn: '2024-01-31',
        usefulLifeMonths: 36,
        residualPercent: 10,
        on,
      })!;
    expect(of('2024-01-31').valueMinor).toBe(1_000_001);
    const values = Array.from({ length: 50 }, (_, index) => of(addMonths('2024-01-31', index)));
    values.forEach((row, index) => {
      expect(Number.isInteger(row.valueMinor)).toBe(true);
      if (index > 0) expect(row.valueMinor).toBeLessThanOrEqual(values[index - 1]!.valueMinor);
      expect(row.valueMinor).toBeGreaterThanOrEqual(row.residualMinor);
    });
    expect(values.at(-1)!.valueMinor).toBe(values[36]!.residualMinor);
    expect(
      estimateOf({
        costMinor: null,
        acquiredOn: '2024-01-31',
        usefulLifeMonths: 36,
        residualPercent: 10,
        on: '2026-01-01',
      }),
    ).toBeNull();
  });

  it('counts only whole months, also over the end of February', () => {
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(monthsBetween('2024-01-31', '2024-02-28')).toBe(0);
    expect(monthsBetween('2024-01-31', '2024-02-29')).toBe(1);
    expect(monthsBetween('2024-06-15', '2024-06-01')).toBe(0);
  });
});

describe('labels and words', () => {
  it('draw a barcode for every tag of the register', async () => {
    for (const { tag } of (await p.list()).items) {
      const code = barsOf(tag)!;
      // Each letter, with the star on both sides, has five bars.
      expect(code.bars).toHaveLength((tag.length + 2) * 5);
      const last = code.bars.at(-1)!;
      expect(last.x + last.width).toBe(code.width);
    }
    expect(barsOf('ট্যাগ')).toBeNull();
  });

  it('say the same in both languages', () => {
    const leaves = (value: object, at = ''): [string, string][] =>
      Object.entries(value).flatMap(([name, child]) =>
        typeof child === 'string' ? [[at + name, child]] : leaves(child, `${at}${name}.`),
      );
    const names = (text: string) =>
      [
        ...new Set(
          [...text.matchAll(/(?<!(?:one|other|=\d) )\{(\w+)[,}]/g)].map((found) => found[1]!),
        ),
      ].sort();
    const bangla = new Map(leaves(bn));
    const english = leaves(en);
    expect([...bangla.keys()]).toEqual(english.map(([name]) => name));
    for (const [name, text] of english) {
      expect(text.trim(), name).not.toBe('');
      const shown = names(text).filter((word) => bangla.get(name)!.includes(`{${word}`));
      expect(shown, name).toEqual(names(text));
    }
  });
});
