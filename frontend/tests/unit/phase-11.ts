import { expect } from 'vitest';
import type {
  Asset,
  AssetDetail,
  AssetDisposal,
  AssetMaintenance,
  AssetPage,
  AssetRegistration,
  AssetSetup,
  AssetSourcePage,
  AssetVerification,
  AssetVerificationLinePage,
} from '@/api/types';
import { put, read, type Caller } from './mock-api';
import { get, head, itemId, key, main, ok, post, records, selina, taka } from './phase-09';

export { get, head, key, ok, post, put, read, records, selina, taka };

/** Keeps the register of the whole school. Decides about no disposal. */
export const roksana = { account: 'usr_roksana' };
/** Decides about disposals. */
export const farhana = { account: 'usr_farhana' };
export const nasrin = { account: 'usr_nasrin' };

export const member = (person: string, tenant = 'rajarbag') => `mbr_${tenant}_${person}`;
export const seeded = (name: string, tenant = 'rajarbag') => `ast_${tenant}_${name}`;
export const store = () => records().assets;

export const setup = (caller: Caller = roksana): Promise<AssetSetup> =>
  ok(get('/assets/setup', caller));
export const detail = (id: string, caller: Caller = roksana): Promise<AssetDetail> =>
  ok(get(`/assets/records/${id}`, caller));
export const list = (query = '', caller: Caller = roksana): Promise<AssetPage> =>
  ok(get(`/assets/records?pageSize=100${query && `&${query}`}`, caller));

/** Sends a step with the version the asset has now. */
export async function step(id: string, path: string, body: object, caller: Caller = roksana) {
  const { asset } = await detail(id);
  return post(
    `/assets/records/${id}/${path}`,
    { version: asset.version, submissionKey: key(), ...body },
    caller,
  );
}
export const done = async (...sent: Parameters<typeof step>): Promise<AssetDetail> =>
  ok(step(...sent));

export const person = (who: string) => ({
  kind: 'person',
  custodianId: member(who),
  department: null,
});
export const team = (department: string) => ({
  kind: 'department',
  custodianId: null,
  department,
});
export const assign = (id: string, custodian: object, caller?: Caller) =>
  step(id, 'assignment', { custodian, purpose: 'Lessons', expectedReturnOn: null }, caller);

export async function spot(roomId: string | null = null) {
  const { campuses } = await setup();
  return { campusId: campuses[0]!.id, roomId, place: 'Shelf 2' };
}

/** The store hands out microscopes, as in the phase before this one. */
export async function handOut(quantity: number, locationId = main()) {
  await ok(
    post(
      '/inventory/issues',
      {
        locationId,
        department: 'science',
        recipient: 'Laboratory 1',
        purpose: 'Biology practical',
        lines: [{ itemId: itemId('EQ-MIC-01'), quantity }],
        submissionKey: key(),
      },
      selina,
    ),
    201,
  );
  const { items }: AssetSourcePage = await ok(get('/assets/sources?state=open', roksana));
  const source = items.find((row) => row.quantity === quantity && row.registeredUnits.length === 0);
  expect(source).toBeDefined();
  return source!;
}

export async function registration(sourceId: string, units: number[]) {
  const { categories } = await setup();
  return {
    sourceId,
    name: { en: 'Microscope', bn: 'অণুবীক্ষণ যন্ত্র' },
    categoryId: categories.find((row) => row.name.en === 'Laboratory equipment')!.id,
    manufacturer: 'Demo Optics',
    model: 'M1',
    condition: 'new',
    department: 'science',
    warrantyUntil: null,
    ...(await spot()),
    units: units.map((unit) => ({ unit, serialNumber: '', tag: null })),
    submissionKey: key(),
  };
}
export const register = async (sourceId: string, units: number[]): Promise<AssetRegistration> =>
  ok(post('/assets/registrations', await registration(sourceId, units), roksana), 201);

export async function byHand(more: object = {}) {
  const { categories } = await setup();
  return {
    name: { en: 'Steel shelf', bn: 'স্টিলের তাক' },
    description: '',
    categoryId: categories.find((row) => row.name.en === 'Furniture')!.id,
    tag: null,
    serialNumber: '',
    manufacturer: '',
    model: '',
    condition: 'good',
    department: 'administration',
    ...(await spot()),
    acquiredOn: '2020-03-01',
    method: 'earlier_purchase',
    costMinor: taka(8_000),
    provenance: 'Old asset book, page 12',
    warrantyUntil: null,
    submissionKey: key(),
    ...more,
  };
}
export const shelf = async (more?: object): Promise<Asset> =>
  (await ok(post('/assets/records', await byHand(more), roksana), 201)).asset;

export const plan = (assetId: string, more: object = {}, caller: Caller = roksana) =>
  post(
    '/assets/maintenance',
    {
      assetId,
      kind: 'repair',
      description: 'It makes a noise',
      dueOn: null,
      provider: '',
      repeatMonths: null,
      estimatedCostMinor: null,
      submissionKey: key(),
      ...more,
    },
    caller,
  );
export const onJob = (row: AssetMaintenance, path: string, body: object) =>
  post(
    `/assets/maintenance/${row.id}/${path}`,
    { version: row.version, submissionKey: key(), ...body },
    roksana,
  );

export const askDisposal = (assetId: string, more: object = {}, caller: Caller = roksana) =>
  post(
    '/assets/disposals',
    {
      assetId,
      method: 'scrap',
      reason: 'Beyond repair',
      support: 'File 14',
      submissionKey: key(),
      ...more,
    },
    caller,
  );
export const onDisposal = (
  row: AssetDisposal,
  path: string,
  body: object,
  caller: Caller = roksana,
) =>
  post(
    `/assets/disposals/${row.id}/${path}`,
    { version: row.version, submissionKey: key(), ...body },
    caller,
  );

export const startCheck = async (more: object = {}) =>
  post(
    '/assets/verifications',
    {
      title: 'A look around',
      campusId: (await setup()).campuses[0]!.id,
      roomId: null,
      department: null,
      categoryId: null,
      submissionKey: key(),
      ...more,
    },
    roksana,
  );
export const linesOf = (id: string): Promise<AssetVerificationLinePage> =>
  ok(get(`/assets/verifications/${id}/lines?pageSize=100`, roksana));
export const onCheck = (id: string, path: string, body: object, caller: Caller = roksana) =>
  post(`/assets/verifications/${id}/${path}`, { submissionKey: key(), ...body }, caller);
export const checkOf = (id: string): Promise<AssetVerification> =>
  ok(get(`/assets/verifications/${id}`, roksana));
