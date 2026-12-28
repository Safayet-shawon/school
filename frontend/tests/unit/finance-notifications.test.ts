import { describe, expect, it } from 'vitest';
import type { AppNotification, Payment, Refund } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { change } from './phase-02';
import { get, post } from './phase-03';
import {
  collect,
  collection,
  head,
  jahangir,
  key,
  ok,
  openInvoices,
  records,
  shirin,
  sibling,
  startOnline,
  step,
  submitOnline,
  tahmid,
} from './phase-08';

setUpMockApi();

const inbox = async (): Promise<AppNotification[]> =>
  (await ok(get('/notifications', shirin))).filter(
    (row: AppNotification) => row.kind === 'finance',
  );
const text = async () => JSON.stringify(await ok(get('/notifications', shirin)));

/** Ends the link the way the office does it, not by writing in the records. */
const revoke = async (studentId = tahmid) => {
  const link = records().guardianLinks.find(
    (row) => row.studentId === studentId && row.memberId === 'mbr_rajarbag_shirin',
  )!;
  await ok(
    post(`/guardian-links/${link.id}/revocation`, {
      version: link.version,
      basis: 'court_order',
      reason: 'Order shown at the office',
    }),
  );
};

const pay = async (studentId = tahmid): Promise<Payment> => {
  const [first] = await openInvoices(studentId);
  return ok(
    post('/finance/payments', collection([first!.id], 40_000, { studentId }), jahangir),
    201,
  );
};

const refund = async (payment: Payment): Promise<Refund> => {
  const asked: Refund = await ok(
    post(
      '/finance/refunds',
      {
        paymentId: payment.id,
        amountMinor: 30_000,
        treatment: 'due_again',
        reason: 'Paid twice',
        submissionKey: key(),
      },
      jahangir,
    ),
    201,
  );
  const approved: Refund = await ok(
    step(
      `/finance/refunds/${asked.id}/decision`,
      asked.version,
      { decision: 'approved', note: '' },
      head,
    ),
  );
  return ok(step(`/finance/refunds/${asked.id}/payout`, approved.version));
};

const remind = async (studentIds: string[]) => {
  await ok(post('/finance/reminders', { studentIds, submissionKey: key() }, jahangir), 201);
  await ok(post('/finance/reminders/dispatch', { submissionKey: key() }, jahangir));
};

/** What each kind says, and what must not be readable once the link has ended. */
const kinds: [string, () => Promise<{ title: RegExp; secrets: string[] }>][] = [
  [
    'a payment at the desk',
    async () => {
      const { receiptNumber } = await pay();
      return { title: /^Payment received/, secrets: [receiptNumber!, '৳400'] };
    },
  ],
  [
    'an online payment',
    async () => {
      const [first] = await openInvoices();
      const started: Payment = await ok(startOnline([first!.id], 12_300), 201);
      const paid: Payment = await ok(submitOnline(started, 'success'));
      return { title: /^Payment received/, secrets: [paid.receiptNumber!, '৳123'] };
    },
  ],
  [
    'a refund',
    async () => {
      const { reference } = await refund(await pay());
      return { title: /^Refund paid/, secrets: [reference, '৳300'] };
    },
  ],
  [
    'a fee reminder',
    async () => {
      await remind([tahmid]);
      return { title: /^Fees due for Tahmid/, secrets: ['Fees due for Tahmid', 'বকেয়া ফি'] };
    },
  ],
];

describe('notifications about money belong to the child', () => {
  it.each(kinds)('hides %s as soon as the link is revoked', async (_, happen) => {
    const { title, secrets } = await happen();
    const told = (await inbox()).find((row) => title.test(row.title.en));
    // It names its child, so a guardian of two opens the right fees.
    expect(told).toMatchObject({ studentId: tahmid, target: 'children' });
    const before = await text();
    for (const secret of secrets) expect(before).toContain(secret);

    await revoke();
    expect(await inbox()).toEqual([]);
    const after = await text();
    for (const secret of secrets) expect(after).not.toContain(secret);
    // The office still has the record. Only this reader lost the right to it.
    expect(records().notifications.some(({ id }) => id === told!.id)).toBe(true);
  });

  it('asks for the link with every reading, not only when the note was written', async () => {
    await pay();
    expect(await inbox()).toHaveLength(1);
    const set = (status: 'verified' | 'revoked') =>
      change((all) => {
        for (const row of all.guardianLinks) if (row.studentId === tahmid) row.status = status;
      });
    set('revoked');
    expect(await inbox()).toEqual([]);
    set('verified');
    expect(await inbox()).toHaveLength(1);
  });

  it('keeps the notes about the other child', async () => {
    const kept = await pay(sibling);
    const gone = await pay();
    await remind([tahmid, sibling]);
    expect(new Set((await inbox()).map((row) => row.studentId))).toEqual(
      new Set([tahmid, sibling]),
    );
    await revoke();
    const left = await inbox();
    expect(left).toHaveLength(2);
    expect(left.every((row) => row.studentId === sibling)).toBe(true);
    expect(await text()).toContain(kept.receiptNumber!);
    expect(await text()).not.toContain(gone.receiptNumber!);
  });

  it('tells nobody new after the link ended', async () => {
    await revoke();
    const told = records().notifications.length;
    const [first] = await openInvoices();
    await ok(collect([first!.id], 10_000), 201);
    expect(records().notifications.length).toBe(told);
  });

  it('never addresses a family without naming the child', async () => {
    await refund(await pay());
    await remind([tahmid]);
    const family = records().notifications.filter(
      (row) => row.kind === 'finance' && row.target === 'children',
    );
    expect(family).toHaveLength(3);
    for (const { to } of family) {
      expect(to).toEqual({ childId: tahmid, guardianId: 'usr_shirin' });
    }
  });
});
