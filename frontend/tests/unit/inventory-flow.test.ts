// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { InventoryApprovalList, PurchaseReturn, Sale, SpendingReport } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { tahmid } from './phase-08';
import * as p from './phase-09';

setUpMockApi();
const { get, head, jahangir, ok, post, selina, step, taka } = p;

describe('starting records of the stores', () => {
  it('tell one story in stock, documents and ledger', async () => {
    await p.storeAgrees();
  });

  it('hold something in every state a person has to deal with', async () => {
    const { items }: InventoryApprovalList = await ok(get('/inventory/approvals', head));
    expect(new Set(items.map((row) => row.kind))).toEqual(
      new Set(['requisition', 'supplier_invoice', 'stock_adjustment', 'sale_return']),
    );
    const overview = await ok(get('/inventory/overview', selina));
    expect(overview.low.length).toBeGreaterThan(1);
    expect(overview.notValued).toBeGreaterThan(0);
    expect(overview.sales.pending).toBe(1);
    const other = p.records('meghna').inventory;
    expect(Object.values(other).flat()).toEqual([]);
  });
});

describe('from books that run low to a reconciled ledger', () => {
  it('goes the whole way, and every step is one event', async () => {
    const before = await p.level(p.maths);
    expect(before.item.low).toBe(true);
    const start = {
      stock: await p.balance('1200'),
      owed: await p.balance('2000'),
      bank: await p.balance('1010'),
      cash: await p.balance('1000'),
      sales: await p.balance('4200'),
      cost: await p.balance('5200'),
    };

    // Asked for, approved, offered, chosen, ordered and sent: nothing of it is stock or money.
    const order = await p.ordered();
    expect(order.status).toBe('sent');
    expect((await p.level(p.maths)).item).toMatchObject({
      onHand: before.item.onHand,
      onOrder: 60,
    });
    expect(await p.balance('1200')).toBe(start.stock);

    // A part comes. It is there, and cannot be sold before its cost is agreed.
    const goods = await ok(p.receive(order, 36, { rejected: 2, damaged: 2 }), 201);
    expect(goods.lines[0]).toMatchObject({ accepted: 36, rejected: 2, damaged: 2 });
    expect((await p.level(p.maths)).item).toMatchObject({
      onHand: before.item.onHand + 36,
      notValued: 36,
      available: before.item.available,
      onOrder: 24,
    });
    expect(await p.balance('1200')).toBe(start.stock);
    expect((await p.orderOf(order.id)).status).toBe('partially_received');

    // The supplier asks for more than came and at a higher price. Only what came is recognised.
    const waiting = await ok(p.claim(order, 40, 140), 201);
    expect(waiting).toMatchObject({ status: 'waiting', matched: false, dueMinor: 0 });
    expect(waiting.lines[0].problems).toEqual(['quantity', 'price']);
    expect(await p.balance('2000')).toBe(start.owed);
    expect((await p.accept(waiting, 40)).status).toBe(409);
    const invoice = await ok(p.accept(waiting, 36, 'order'));
    const owed = 36 * taka(138);
    expect(invoice).toMatchObject({ status: 'unpaid', approvedMinor: owed, dueMinor: owed });
    expect(await p.balance('1200')).toBe(start.stock + owed);
    expect(await p.balance('2000')).toBe(start.owed + owed);
    expect((await p.level(p.maths)).item).toMatchObject({
      notValued: 0,
      available: before.item.available + 36,
    });

    // Paid in two parts by accounts, not by whoever approved it.
    const partly = await ok(p.pay(invoice, taka(2_000)));
    expect(partly.status).toBe('partially_paid');
    const paid = await ok(p.pay(partly, owed - taka(2_000)));
    expect(paid).toMatchObject({ status: 'paid', dueMinor: 0 });
    expect(paid.journals).toHaveLength(3);
    expect(await p.balance('2000')).toBe(start.owed);
    expect(await p.balance('1010')).toBe(start.bank - owed);

    // Sold to a student. The oldest books go first, at the cost they came with.
    const old = before.item.available;
    const sold: Sale = await ok(
      p.sell(p.maths, old + 2, { studentId: tahmid, receivedMinor: taka(5_000) }),
      201,
    );
    const total = (old + 2) * taka(180);
    expect(sold).toMatchObject({
      status: 'completed',
      totalMinor: total,
      changeMinor: taka(5_000) - total,
    });
    expect(sold.student!.id).toBe(tahmid);
    expect(sold.receiptNumber).toMatch(/^SRC-2026-/);
    // Which entries it led to is for those who keep the accounts.
    expect(sold.journals).toEqual([]);
    expect((await ok(get(`/store/sales/${sold.id}`, jahangir))).journals).toHaveLength(2);
    const cost = old * taka(140) + 2 * taka(138);
    expect(await p.balance('5200')).toBe(start.cost + cost);
    expect(await p.balance('4200')).toBe(start.sales + total);
    // It is a receipt of the shop, never a bill for tuition.
    expect(p.records().invoices.some((row) => JSON.stringify(row).includes(sold.id))).toBe(false);

    // One comes back. The first in was the first out, and returns follow the same order.
    const asked = await ok(p.giveBack(sold, 1), 201);
    expect(await p.balance('4200')).toBe(start.sales + total);
    await ok(p.decide(`/store/returns/${asked.id}`, asked.version));
    expect(await p.balance('4200')).toBe(start.sales + total - taka(180));
    expect(await p.balance('5200')).toBe(start.cost + cost - taka(140));
    expect(await p.balance('1000')).toBe(start.cash + total - taka(180));
    const after: Sale = await ok(get(`/store/sales/${sold.id}`, selina));
    expect(after).toMatchObject({ status: 'partly_returned', refundedMinor: taka(180) });
    expect((await p.level(p.maths)).item.onHand).toBe(36 - 2 + 1);
    await p.storeAgrees();
  });
});

describe('corrections', () => {
  it('send goods back that were not invoiced, without any money', async () => {
    const order = await p.ordered();
    const goods = await ok(p.receive(order, 60), 201);
    const owed = await p.balance('2000');
    const row = await ok(sendBack(goods.lines[0]!.id, goods.id, 10), 201);
    const done: PurchaseReturn = await ok(p.decide(`/procurement/returns/${row.id}`, row.version));
    expect(done).toMatchObject({ status: 'approved', creditMinor: 0 });
    expect(await p.balance('2000')).toBe(owed);
    // Nobody can be asked to pay for them any more.
    expect((await p.orderOf(order.id)).lines[0]).toMatchObject({ toInvoice: 50, returned: 10 });
    await p.storeAgrees();
  });

  it('credit goods that were invoiced at their own cost, also when they were paid', async () => {
    const { goods, invoice } = await p.bought();
    const paid = await ok(p.pay(invoice, invoice.dueMinor));
    const row = await ok(sendBack(goods.lines[0]!.id, goods.id, 10), 201);
    await ok(p.decide(`/procurement/returns/${row.id}`, row.version));
    const credit = 10 * taka(138);
    const report: SpendingReport = await ok(get('/procurement/report', jahangir));
    expect(report.suppliers.find((item) => item.of.id === paid.supplier.id)!.dueMinor).toBe(
      -credit,
    );
    // The next invoice of the supplier is smaller by that much.
    const next = await p.bought(p.maths, 20);
    expect(next.invoice).toMatchObject({
      approvedMinor: 20 * taka(138),
      creditedMinor: credit,
      dueMinor: 10 * taka(138),
    });
    expect((await p.pay(next.invoice, 10 * taka(138) + 1)).status).toBe(409);
    await p.storeAgrees();
  });

  it('cancel what has not come, and nothing that has', async () => {
    const order = await p.ordered();
    await ok(p.receive(order, 40), 201);
    const now = await p.orderOf(order.id);
    const cancel = (quantity: number) =>
      step(`/procurement/orders/${order.id}/cancellation`, now.version, {
        reason: 'The supplier has no more',
        lines: [{ orderLineId: now.lines[0]!.id, quantity }],
      });
    expect((await cancel(21)).status).toBe(409);
    expect(await ok(cancel(20))).toMatchObject({ status: 'completed' });
    await p.storeAgrees();
  });

  it('correct a supplier balance after somebody else agreed', async () => {
    const { invoice } = await p.bought();
    const ask = (amountMinor: number, direction = 'less') =>
      post(
        '/procurement/payable-adjustments',
        {
          invoiceId: invoice.id,
          direction,
          amountMinor,
          reason: 'Agreed on the phone',
          submissionKey: p.key(),
        },
        jahangir,
      );
    expect((await ask(invoice.dueMinor + 1)).status).toBe(409);
    const row = await ok(ask(taka(100)), 201);
    expect((await p.invoiceOf(invoice.id)).dueMinor).toBe(invoice.dueMinor);
    await ok(p.decide(`/procurement/payable-adjustments/${row.id}`, row.version));
    expect((await p.invoiceOf(invoice.id)).dueMinor).toBe(invoice.dueMinor - taka(100));
    await p.storeAgrees();
  });

  it('write stock off and find some again, each as its own entry', async () => {
    const stock = await p.balance('1200');
    const adjust = (lines: object[], kind = 'correction') =>
      post(
        '/inventory/adjustments',
        { kind, locationId: p.main(), reason: 'Counted twice', lines, submissionKey: p.key() },
        selina,
      );
    const row = await ok(
      adjust([
        { itemId: p.itemId('OF-A4-80'), quantity: -1, unitCostMinor: null },
        { itemId: p.itemId('LB-TUB-15'), quantity: 2, unitCostMinor: taka(15) },
      ]),
      201,
    );
    expect(await p.balance('1200')).toBe(stock);
    await ok(p.decide(`/inventory/adjustments/${row.id}`, row.version));
    expect(await p.balance('1200')).toBe(stock - taka(420) + taka(30));
    const own = p.records().journals.filter((item) => item.sourceId.startsWith(row.id));
    expect(own.map((item) => item.sourceId)).toEqual([`${row.id}:loss`, `${row.id}:found`]);
    await p.storeAgrees();
  });

  it('turn a count into a request, never into a silent change', async () => {
    const id = p.itemId('OF-MRK-BK');
    const { onHand } = await p.at('OF-MRK-BK', p.main());
    const count = (expected: number, counted: number) =>
      post(
        '/inventory/counts',
        {
          locationId: p.main(),
          note: '',
          lines: [{ itemId: id, expected, counted }],
          submissionKey: p.key(),
        },
        selina,
      );
    expect((await count(onHand + 1, onHand)).body.fields).toEqual({ 'lines.0.counted': 'moved' });
    const equal = await ok(count(onHand, onHand), 201);
    expect(equal.adjustment).toBeNull();
    const row = await ok(count(onHand, onHand - 3), 201);
    expect((await p.at('OF-MRK-BK', p.main())).onHand).toBe(onHand);
    const { version } = await ok(get(`/inventory/adjustments/${row.adjustment.id}`, head));
    await ok(p.decide(`/inventory/adjustments/${row.adjustment.id}`, version));
    expect((await p.at('OF-MRK-BK', p.main())).onHand).toBe(onHand - 3);
    await p.storeAgrees();
  });

  it('move goods between stores without touching what they are worth', async () => {
    const journals = p.records().journals.length;
    const before = await p.level(p.book);
    const move = (quantity: number) =>
      post(
        '/inventory/transfers',
        {
          fromId: p.main(),
          toId: p.shop(),
          note: '',
          lines: [{ itemId: p.itemId(p.book), quantity }],
          submissionKey: p.key(),
        },
        selina,
      );
    await ok(move(200), 201);
    const after = await p.level(p.book);
    expect(after.item).toMatchObject({
      onHand: before.item.onHand,
      valueMinor: before.item.valueMinor,
    });
    expect(p.records().journals).toHaveLength(journals);
    expect((await move(10_000)).body.fields).toEqual({ 'lines.0.quantity': 'not_enough_stock' });
    await p.storeAgrees();
  });

  it('keep the asset an issue handed out for the later register of assets', async () => {
    await ok(
      post(
        '/inventory/issues',
        {
          locationId: p.main(),
          department: 'science',
          recipient: 'Laboratory 1',
          purpose: 'Biology practical',
          lines: [{ itemId: p.itemId('EQ-MIC-01'), quantity: 1 }],
          submissionKey: p.key(),
        },
        selina,
      ),
      201,
    );
    const { items } = await ok(get('/inventory/asset-references', selina));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ quantity: 1, valueMinor: taka(14_500) });
    await p.storeAgrees();
  });
});

function sendBack(deliveryLineId: string, deliveryId: string, quantity: number) {
  return post(
    '/procurement/returns',
    {
      deliveryId,
      reason: 'Pages are missing',
      lines: [{ deliveryLineId, quantity }],
      submissionKey: p.key(),
    },
    selina,
  );
}
