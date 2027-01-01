import { describe, expect, it } from 'vitest';
import { call, setUpMockApi } from './mock-api';
import { changesNothing, head } from './phase-09';
import { variantsOf } from './request-shapes';

const roksana = { account: 'usr_roksana' };
const submissionKey = 'a-key-of-its-own';
const command = { version: 1, submissionKey };
const why = { ...command, reason: 'A reason' };
const name = { en: 'Name', bn: 'নাম' };
const day = '2026-10-10';
const place = { campusId: 'c', roomId: 'r', place: 'p' };
const custodian = { kind: 'person', custodianId: 'm', department: null };
const kept = {
  name,
  categoryId: 'c',
  manufacturer: 'm',
  model: 'm',
  condition: 'new',
  department: 'ict',
  warrantyUntil: day,
  ...place,
  submissionKey,
};
const asset = '/assets/records/{assetId}';
const job = '/assets/maintenance/{jobId}';
const check = '/assets/verifications/{verificationId}';
const disposal = '/assets/disposals/{disposalId}';

/** Every request that changes something, with a body that has the right form. */
export const assetChanges: ['post' | 'put', string, object, object][] = [
  ['put', '/assets/settings', { ...command, tagPrefix: 'AST', verifyEveryMonths: 12 }, roksana],
  [
    'post',
    '/assets/categories',
    { name, usefulLifeMonths: 12, residualPercent: 10, submissionKey },
    roksana,
  ],
  [
    'put',
    '/assets/categories/{categoryId}',
    { ...command, name, usefulLifeMonths: 12, residualPercent: 10, status: 'active' },
    roksana,
  ],
  [
    'post',
    '/assets/registrations',
    { ...kept, sourceId: 's', units: [{ unit: 1, serialNumber: 's', tag: 'T-1' }] },
    roksana,
  ],
  [
    'post',
    '/assets/records',
    {
      ...kept,
      description: 'd',
      tag: 'T-1',
      serialNumber: 's',
      acquiredOn: day,
      method: 'donation',
      costMinor: 100,
      provenance: 'p',
    },
    roksana,
  ],
  [
    'put',
    asset,
    {
      ...why,
      name,
      description: 'd',
      categoryId: 'c',
      serialNumber: 's',
      manufacturer: 'm',
      model: 'm',
      department: 'ict',
      warrantyUntil: day,
    },
    roksana,
  ],
  ['post', `${asset}/cost`, { ...why, costMinor: 100 }, roksana],
  [
    'post',
    `${asset}/documents`,
    { ...command, title: 't', kind: 'invoice', reference: 'r' },
    roksana,
  ],
  [
    'post',
    `${asset}/assignment`,
    { ...command, custodian, purpose: 'p', expectedReturnOn: '2026-12-12' },
    roksana,
  ],
  ['post', `${asset}/return`, { ...command, ...place, condition: 'good', note: 'n' }, roksana],
  ['post', `${asset}/transfer`, { ...why, ...place, custodian }, roksana],
  [
    'post',
    `${asset}/incidents`,
    { ...command, kind: 'damage', happenedOn: day, description: 'd' },
    roksana,
  ],
  ['post', `${asset}/recovery`, { ...command, ...place, condition: 'good', note: 'n' }, roksana],
  [
    'post',
    '/assets/maintenance',
    {
      assetId: 'a',
      kind: 'preventive',
      description: 'd',
      dueOn: '2026-12-12',
      provider: 'p',
      repeatMonths: 6,
      estimatedCostMinor: 100,
      submissionKey,
    },
    roksana,
  ],
  ['post', `${job}/start`, { ...command, provider: 'p' }, roksana],
  [
    'post',
    `${job}/completion`,
    { ...command, completedOn: day, result: 'r', condition: 'good', costMinor: 100 },
    roksana,
  ],
  ['post', `${job}/cancellation`, why, roksana],
  [
    'post',
    '/assets/verifications',
    {
      title: 't',
      campusId: 'c',
      roomId: 'r',
      department: 'ict',
      categoryId: 'c',
      submissionKey,
    },
    roksana,
  ],
  ['post', `${check}/findings`, { ...command, assetId: 'a', finding: 'found', note: 'n' }, roksana],
  ['post', `${check}/finish`, command, roksana],
  [
    'post',
    `${check}/resolutions`,
    { ...command, assetId: 'a', resolution: 'located', note: 'n' },
    roksana,
  ],
  ['post', `${check}/cancellation`, why, roksana],
  [
    'post',
    '/assets/disposals',
    { assetId: 'a', method: 'scrap', reason: 'r', support: 's', submissionKey },
    roksana,
  ],
  ['post', `${disposal}/decision`, { ...command, decision: 'approved', note: 'n' }, head],
  ['post', `${disposal}/completion`, why, roksana],
  ['post', `${disposal}/cancellation`, why, roksana],
];

const sentTo = (path: string) => path.replaceAll(/\{\w+\}/g, 'x');

/** Every rule of the contract is broken once and sent. Nothing may be accepted or changed. */
export function strictAssets(part: 0 | 1 | 2) {
  setUpMockApi();
  const mine = assetChanges.filter((_, index) => index % 3 === part);
  describe('requests about assets', { timeout: 90_000 }, () => {
    it.each(mine)('%s %s refuses every broken body', async (method, path, good, caller) => {
      const { broken } = variantsOf(path, method, good);
      expect(broken.length).toBeGreaterThan(2);
      await changesNothing(async () => {
        const accepted: string[] = [];
        for (const { name: what, body } of broken) {
          const init = { method: method.toUpperCase(), body: JSON.stringify(body) };
          const answer = await call(sentTo(path), caller, init);
          if (answer.status !== 422) accepted.push(`${what}: ${answer.status}`);
        }
        for (const body of ['', 'null', '[]', '{']) {
          const answer = await call(sentTo(path), caller, { method: method.toUpperCase(), body });
          if (answer.status !== 422) accepted.push(`${body}: ${answer.status}`);
        }
        expect(accepted).toEqual([]);
      });
    });

    it('come from nobody without the right to send them', async () => {
      await changesNothing(async () => {
        for (const [method, path, good] of mine) {
          const send = (who: object) =>
            call(sentTo(path), who, { method: method.toUpperCase(), body: JSON.stringify(good) });
          expect((await send({})).status, path).toBe(401);
          const strangers = ['shirin', 'nasrin', 'tahmid', 'anis', 'selina', 'jahangir'];
          // The campus office asks for a disposal and never decides about one.
          if (path.endsWith('/decision')) strangers.push('roksana');
          for (const person of strangers) {
            const { status } = await send({ account: `usr_${person}` });
            expect(status, `${person} ${path}`).toBe(403);
          }
        }
      });
    });
  });
}
