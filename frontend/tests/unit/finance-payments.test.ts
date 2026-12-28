import { describe, expect, it } from 'vitest';
import type { FinanceExceptionPage, Payment, Receipt } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { admin, get, post } from './phase-03';
import {
  accountOf,
  booksAgree,
  changesNothing,
  childFees,
  collect,
  collection,
  head,
  invoiceOf,
  jahangir,
  key,
  ok,
  openInvoices,
  records,
  shirin,
  sibling,
  startOnline,
  step,
  stranger,
  submitOnline,
  tahmid,
} from './phase-08';

setUpMockApi();

const callback = (provider: string, body: object) =>
  post(`/payment-callbacks/${provider}`, body, {});
const exceptions = async (kind: string): Promise<FinanceExceptionPage['items']> =>
  (await ok(get(`/finance/exceptions?kind=${kind}&pageSize=50`, jahangir))).items;

describe('collection desk', () => {
  it('takes cash for the oldest invoice first and writes one receipt', async () => {
    const [first, second] = await openInvoices();
    const amount = first!.dueMinor + 5000;
    const payment: Payment = await ok(collect([second!.id, first!.id], amount), 201);
    expect(payment).toMatchObject({ status: 'confirmed', method: 'cash', simulated: false });
    expect(payment.allocations.map((row) => [row.invoiceId, row.amountMinor])).toEqual([
      [first!.id, first!.dueMinor],
      [second!.id, 5000],
    ]);
    expect((await invoiceOf(first!.id)).status).toBe('paid');
    expect((await invoiceOf(second!.id)).paidMinor).toBe(5000);
    const receipt: Receipt = await ok(get(`/finance/receipts/${payment.receiptId}`, jahangir));
    expect(receipt.lines.map((row) => row.dueAfterMinor)).toEqual([0, second!.dueMinor - 5000]);
    await booksAgree();
  });

  it('refuses impossible amounts and saves nothing', async () => {
    const [first] = await openInvoices();
    for (const [amount, status] of [
      [0, 422],
      [-100, 422],
      [10.5, 422],
      ['100', 422],
      [first!.dueMinor + 1, 409],
    ] as const) {
      const answer = await changesNothing(() => collect([first!.id], amount as number));
      expect(answer.status, String(amount)).toBe(status);
      expect(answer.body.fields.amountMinor).toBeTruthy();
    }
  });

  it('refuses invoices of somebody else, cancelled ones and none at all', async () => {
    const [first] = await openInvoices();
    const other = (await accountOf(stranger)).invoices[0]!;
    for (const ids of [[], [other.id], [first!.id, 'inv_none'], [first!.id, first!.id]]) {
      const answer = await changesNothing(() => collect(ids, 100));
      expect(answer.status).toBe(422);
    }
  });

  it('answers a repeated request with the first receipt and takes no money twice', async () => {
    const [first] = await openInvoices();
    const body = collection([first!.id], 1000);
    const one: Payment = await ok(post('/finance/payments', body, jahangir), 201);
    const two: Payment = await changesNothing(() =>
      ok(post('/finance/payments', body, jahangir), 201),
    );
    expect(two.receiptNumber).toBe(one.receiptNumber);
    const changed = await changesNothing(() =>
      post('/finance/payments', { ...body, amountMinor: 2000 }, jahangir),
    );
    expect(changed.status).toBe(409);
    expect(changed.body.fields.submissionKey).toBe('used_for_other_content');
    await booksAgree();
  });

  it('confirms nothing but cash by itself', async () => {
    const [first] = await openInvoices();
    const payment: Payment = await ok(collect([first!.id], 1000, { method: 'nagad' }), 201);
    expect(payment).toMatchObject({ status: 'initiated', receiptId: null, simulated: true });
    expect((await invoiceOf(first!.id)).paidMinor).toBe(first!.paidMinor);
    const done: Payment = await ok(
      step(`/finance/payments/${payment.id}/submission`, payment.version, { scenario: 'success' }),
    );
    expect(done.status).toBe('confirmed');
    await booksAgree();
  });
});

describe('demonstration payment of a guardian', () => {
  it('goes from the invoice to receipt, ledger and family history', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], first!.dueMinor), 201);
    expect(started.status).toBe('initiated');
    // Reading it again, as after a redirect back from a provider, proves and changes nothing.
    const again: Payment = await changesNothing(() =>
      ok(get(`/me/children/${tahmid}/payments/${started.id}`, shirin)),
    );
    expect(again).toMatchObject({ status: 'initiated', receiptId: null });
    expect((await childFees()).pendingMinor).toBe(first!.dueMinor);

    const done: Payment = await ok(submitOnline(started, 'success'));
    expect(done).toMatchObject({ status: 'confirmed', refundableMinor: first!.dueMinor });
    const fees = await childFees();
    expect(fees.receipts[0]).toMatchObject({ number: done.receiptNumber, simulated: true });
    expect(fees.invoices.find((row) => row.id === first!.id)!.status).toBe('paid');
    expect(fees.pendingMinor).toBe(0);
    expect(records().journals.filter((row) => row.sourceId === done.id)).toHaveLength(1);
    await booksAgree();
  });

  it('ends a declined payment and lets the family try again', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], first!.dueMinor), 201);
    const failed: Payment = await ok(submitOnline(started, 'failure'));
    expect(failed).toMatchObject({ status: 'failed', failure: 'declined', receiptId: null });
    expect((await submitOnline(failed, 'success')).status).toBe(409);
    const next: Payment = await ok(startOnline([first!.id], first!.dueMinor), 201);
    expect(next.id).not.toBe(started.id);
    expect((await ok<Payment>(submitOnline(next, 'success'))).status).toBe('confirmed');
    await booksAgree();
  });

  it('waits after a timeout, holds the amount and confirms once when asked', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], first!.dueMinor), 201);
    const waiting: Payment = await ok(submitOnline(started, 'timeout'));
    expect(waiting).toMatchObject({ status: 'pending', receiptId: null });
    // Nobody pays the same thing twice in the meantime, neither at home nor at the desk.
    const twice = await changesNothing(() => startOnline([first!.id], 100));
    expect(twice.body.fields.amountMinor).toBe('in_progress');
    expect((await changesNothing(() => collect([first!.id], 100))).status).toBe(409);
    const cancel = await changesNothing(() =>
      step(
        `/me/children/${tahmid}/payments/${waiting.id}/cancellation`,
        waiting.version,
        {},
        shirin,
      ),
    );
    expect(cancel.status).toBe(409);

    const path = `/me/children/${tahmid}/payments/${waiting.id}/check`;
    const body = { version: waiting.version, submissionKey: key() };
    const done: Payment = await ok(post(path, body, shirin));
    expect(done.status).toBe('confirmed');
    const again: Payment = await changesNothing(() => ok(post(path, body, shirin)));
    expect(again.receiptNumber).toBe(done.receiptNumber);
    expect(
      (await exceptions('missing_confirmation')).find((row) => row.paymentId === done.id),
    ).toMatchObject({ status: 'resolved', action: 'confirm_payment' });
    await booksAgree();
  });

  it('writes one receipt for a confirmation that arrives twice', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], 5000), 201);
    const done: Payment = await ok(submitOnline(started, 'duplicate'));
    expect(done.status).toBe('confirmed');
    expect(done.events.map((row) => row.kind)).toContain('duplicate_ignored');
    expect(records().journals.filter((row) => row.sourceId === done.id)).toHaveLength(1);
    expect((await exceptions('duplicate_confirmation')).map((row) => row.paymentId)).toEqual([
      done.id,
    ]);
    await booksAgree();
  });

  it('holds another amount than expected until the office has looked at it', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], 50000), 201);
    const held: Payment = await ok(submitOnline(started, 'mismatch'));
    expect(held).toMatchObject({ status: 'pending', receiptId: null });
    const asked: Payment = await ok(
      step(`/me/children/${tahmid}/payments/${held.id}/check`, held.version, {}, shirin),
    );
    expect(asked.status).toBe('pending');
    const row = (await exceptions('amount_mismatch')).find((item) => item.paymentId === held.id)!;
    expect(row).toMatchObject({ expectedMinor: 50000, receivedMinor: 49000 });
    const resolve = (action: string) =>
      step(`/finance/exceptions/${row.id}/resolution`, row.version, { action, note: 'Looked at' });
    expect((await changesNothing(() => resolve('confirm_payment'))).status).toBe(409);
    await ok(resolve('fail_payment'));
    expect((await childFees()).payments[0]).toMatchObject({
      status: 'failed',
      failure: 'amount_mismatch',
    });
    await booksAgree();
  });
});

describe('answers of a provider', () => {
  it('are believed only when the provider knows them', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], 5000), 201);
    const waiting: Payment = await ok(submitOnline(started, 'timeout'));
    const good = {
      eventId: 'evt-from-outside-1',
      transactionId: waiting.providerReference,
      paymentReference: waiting.reference,
      status: 'succeeded',
      amountMinor: 5000,
    };
    for (const wrong of [
      { transactionId: 'SIM-2026-99999-BKASH' },
      { paymentReference: 'PAY-2026-99999' },
      { amountMinor: 4999 },
      { status: 'failed' },
    ]) {
      const answer = await changesNothing(() => callback('bkash', { ...good, ...wrong }));
      expect(answer.status, JSON.stringify(wrong)).toBe(409);
    }
    expect((await changesNothing(() => callback('nagad', good))).status).toBe(409);
    expect((await callback('rocket', good)).status).toBe(404);
    expect((await callback('bkash', { ...good, amountMinor: -1 })).status).toBe(422);

    expect(await ok(callback('bkash', good))).toEqual({ outcome: 'confirmed' });
    expect(await changesNothing(() => ok(callback('bkash', good)))).toEqual({
      outcome: 'already_processed',
    });
    expect(await ok(callback('bkash', { ...good, eventId: 'evt-from-outside-2' }))).toEqual({
      outcome: 'already_processed',
    });
    const { payments } = records();
    expect(payments.filter((row) => row.id === started.id && row.receipt)).toHaveLength(1);
    await booksAgree();
  });

  it('stay in their own school', async () => {
    const waiting = records().payments.find((row) => row.status === 'pending')!;
    const answer = await post(
      `/payment-callbacks/${waiting.method}`,
      {
        eventId: 'evt-other-school',
        transactionId: waiting.transactionId,
        paymentReference: waiting.reference,
        status: 'succeeded',
        amountMinor: waiting.amountMinor,
      },
      { tenant: 'meghna' },
    );
    expect(answer.status).toBe(409);
  });
});

describe('who reaches a payment', () => {
  it('needs the verified link, and only the own payment', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], 5000), 201);
    const path = `/me/children/${tahmid}/payments/${started.id}`;
    // The other child of the same family is another account.
    expect((await get(`/me/children/${sibling}/payments/${started.id}`, shirin)).status).toBe(404);
    expect(
      (await changesNothing(() => startOnline([first!.id], 100, 'bkash', shirin, sibling))).status,
    ).toBe(422);
    expect(
      (await changesNothing(() => startOnline([first!.id], 100, 'bkash', shirin, stranger))).status,
    ).toBe(404);
    for (const caller of [{ account: 'usr_tahmid' }, jahangir, head]) {
      expect((await get(path, caller)).status, caller.account).toBe(403);
      expect(
        (await changesNothing(() => startOnline([first!.id], 100, 'bkash', caller))).status,
      ).toBe(403);
    }
    // A payment at the desk belongs to the office, although it is about the same child.
    const desk: Payment = await ok(collect([first!.id], 100), 201);
    expect((await get(`/me/children/${tahmid}/payments/${desk.id}`, shirin)).status).toBe(404);
    expect((await childFees()).payments.map((row) => row.id)).not.toContain(desk.id);
  });

  it('closes with the link, also for a repeated request', async () => {
    const [first] = await openInvoices();
    const body = {
      invoiceIds: [first!.id],
      amountMinor: 5000,
      provider: 'bkash',
      submissionKey: key(),
    };
    const path = `/me/children/${tahmid}/payments`;
    const started: Payment = await ok(post(path, body, shirin), 201);
    const send = {
      version: started.version,
      submissionKey: key(),
      scenario: 'timeout',
    };
    await ok(post(`${path}/${started.id}/submission`, send, shirin));
    const link = records().guardianLinks.find(
      (row) => row.studentId === tahmid && row.status === 'verified',
    )!;
    await ok(
      post(
        `/guardian-links/${link.id}/revocation`,
        { version: link.version, basis: 'court_order', reason: 'No longer responsible' },
        admin,
      ),
    );
    for (const run of [
      () => post(path, body, shirin),
      () => post(`${path}/${started.id}/submission`, send, shirin),
      () => step(`${path}/${started.id}/check`, 3, {}, shirin),
      () => get(`${path}/${started.id}`, shirin),
      () => get(`/me/children/${tahmid}/fees`, shirin),
    ]) {
      expect((await changesNothing(run)).status).toBe(404);
    }
  });

  it('refuses an old version of a payment', async () => {
    const [first] = await openInvoices();
    const started: Payment = await ok(startOnline([first!.id], 5000), 201);
    const answer = await changesNothing(() =>
      step(
        `/me/children/${tahmid}/payments/${started.id}/submission`,
        started.version - 1,
        { scenario: 'success' },
        shirin,
      ),
    );
    expect(answer.body.code).toBe('stale_record');
  });
});
