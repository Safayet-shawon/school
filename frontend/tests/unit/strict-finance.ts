import { describe, expect, it } from 'vitest';
import { call, setUpMockApi } from './mock-api';
import { changesNothing, head, jahangir, shirin, tahmid } from './phase-08';
import { variantsOf } from './request-shapes';

const submissionKey = 'a-key-of-its-own';
const command = { version: 1, submissionKey };
const why = { ...command, reason: 'A reason' };
const decision = { ...command, decision: 'approved', note: 'n' };
const name = { en: 'Name', bn: 'নাম' };
const category = { name, code: 'NEW', kind: 'other', incomeAccountId: 'a' };
const structure = {
  name,
  yearId: 'y',
  classId: 'c',
  campusId: null,
  groupId: null,
  items: [{ categoryId: 'c', amountMinor: 100, schedule: 'monthly', dueDay: 10 }],
};
const period = { schedule: 'monthly', month: '2026-11', termId: null };
const plan = {
  yearId: 'y',
  classIds: ['c'],
  sectionId: null,
  categoryIds: ['f'],
  period,
  dueOn: '2026-12-10',
};
const online = { invoiceIds: ['i'], amountMinor: 100, provider: 'bkash', submissionKey };
const handOver = { ...command, scenario: 'success' };
const office = '/finance/payments/{paymentId}';
const home = '/me/children/{studentId}/payments';

/** Every request that changes something, with a body that has the right form. */
const changes: ['post' | 'put', string, object, object][] = [
  ['post', '/finance/categories', category, jahangir],
  ['put', '/finance/categories/{categoryId}', { ...category, version: 1 }, jahangir],
  ['post', '/finance/categories/{categoryId}/status', { version: 1, status: 'active' }, jahangir],
  ['post', '/finance/structures', structure, jahangir],
  ['put', '/finance/structures/{structureId}', { ...structure, version: 1 }, jahangir],
  ['post', '/finance/structures/{structureId}/status', { version: 1, status: 'active' }, jahangir],
  ['post', '/finance/invoice-batches/preview', plan, jahangir],
  ['post', '/finance/invoice-batches', { ...plan, submissionKey }, jahangir],
  [
    'post',
    '/finance/invoices',
    {
      studentId: 's',
      yearId: 'y',
      period,
      lines: [{ categoryId: 'c', amountMinor: 100, note: 'n' }],
      dueOn: '2026-12-10',
      submissionKey,
    },
    jahangir,
  ],
  ['post', '/finance/invoices/{invoiceId}/cancellation', why, jahangir],
  [
    'post',
    '/finance/payments',
    {
      studentId: 's',
      invoiceIds: ['i'],
      amountMinor: 100,
      method: 'cash',
      payerName: 'p',
      note: 'n',
      submissionKey,
    },
    jahangir,
  ],
  ['post', `${office}/submission`, handOver, jahangir],
  ['post', `${office}/check`, command, jahangir],
  ['post', `${office}/cancellation`, command, jahangir],
  [
    'post',
    '/finance/concessions',
    {
      kind: 'discount',
      scope: 'invoice',
      studentId: 's',
      invoiceId: 'i',
      categoryId: null,
      yearId: null,
      amountMinor: 100,
      percent: null,
      reason: 'r',
      submissionKey,
    },
    jahangir,
  ],
  ['post', '/finance/concessions/{concessionId}/decision', decision, head],
  ['post', '/finance/concessions/{concessionId}/reversal', why, head],
  [
    'post',
    '/finance/refunds',
    { paymentId: 'p', amountMinor: 100, treatment: 'due_again', reason: 'r', submissionKey },
    jahangir,
  ],
  ['post', '/finance/refunds/{refundId}/decision', decision, head],
  ['post', '/finance/refunds/{refundId}/payout', command, jahangir],
  ['post', '/finance/reminders', { studentIds: ['s'], submissionKey }, jahangir],
  ['post', '/finance/reminders/dispatch', { submissionKey }, jahangir],
  ['post', '/finance/accounts', { code: '5999', name, type: 'expense', money: null }, jahangir],
  [
    'post',
    '/finance/entries',
    {
      kind: 'expense',
      accountId: 'a',
      moneyAccountId: 'm',
      amountMinor: 100,
      on: '2026-11-17',
      reference: 'r',
      party: 'p',
      note: 'n',
      submissionKey,
    },
    jahangir,
  ],
  [
    'post',
    '/finance/journals',
    {
      on: '2026-11-17',
      narration: 'n',
      lines: [
        { accountId: 'a', debitMinor: 100, creditMinor: 0 },
        { accountId: 'b', debitMinor: 0, creditMinor: 100 },
      ],
      submissionKey,
    },
    jahangir,
  ],
  ['post', '/finance/journals/{journalId}/reversal', { reason: 'r', submissionKey }, jahangir],
  ['post', '/finance/settlements', { provider: 'bkash', submissionKey }, jahangir],
  [
    'post',
    '/finance/exceptions/{exceptionId}/resolution',
    { ...command, action: 'note_only', note: 'n' },
    jahangir,
  ],
  ['post', '/finance/exports', { report: 'dues', filters: {} }, jahangir],
  ['post', home, online, shirin],
  ['post', `${home}/{paymentId}/submission`, handOver, shirin],
  ['post', `${home}/{paymentId}/check`, command, shirin],
  ['post', `${home}/{paymentId}/cancellation`, command, shirin],
];

/**
 * Every rule of the contract is broken once and sent. The requests are spread over three files,
 * because each one opens the records of the whole school and the files run side by side.
 */
export function strictRequests(part: 0 | 1 | 2) {
  setUpMockApi();
  const mine = changes.filter((_, index) => index % 3 === part);
  // One test sends up to a hundred requests, which takes a while on a busy computer.
  describe('requests about money', { timeout: 90_000 }, () => {
    const place = (path: string) =>
      path.replace('/children/{studentId}', `/children/${tahmid}`).replaceAll(/\{\w+\}/g, 'x');

    it.each(mine)('%s %s refuses every broken body', async (method, path, good, caller) => {
      const { broken } = variantsOf(path, method, good);
      expect(broken.length).toBeGreaterThan(2);
      await changesNothing(async () => {
        const accepted: string[] = [];
        for (const { name: what, body } of broken) {
          const init = { method: method.toUpperCase(), body: JSON.stringify(body) };
          const answer = await call(place(path), caller, init);
          if (answer.status !== 422) accepted.push(`${what}: ${answer.status}`);
        }
        for (const body of ['', 'null', '[]', '{']) {
          const answer = await call(place(path), caller, { method: method.toUpperCase(), body });
          if (answer.status !== 422) accepted.push(`${body}: ${answer.status}`);
        }
        expect(accepted).toEqual([]);
      });
    });

    it('come from nobody without the right to send them', async () => {
      await changesNothing(async () => {
        for (const [method, path, good, caller] of mine) {
          const send = (who: object) =>
            call(place(path), who, { method: method.toUpperCase(), body: JSON.stringify(good) });
          expect((await send({})).status, path).toBe(401);
          const strangers =
            caller === shirin
              ? ['usr_jahangir', 'usr_nasrin', 'usr_tahmid']
              : ['usr_shirin', 'usr_nasrin', 'usr_tahmid'];
          // The accounts office asks and pays out, and never decides.
          if (caller === head) strangers.push('usr_jahangir');
          for (const account of strangers) {
            expect((await send({ account })).status, `${account} ${path}`).toBe(403);
          }
        }
      });
    });
  });
}
