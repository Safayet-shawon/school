// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { PurchaseOrder, Sale, SupplierDetail } from '@/api/types';
import { roleTemplates } from '@/mocks/access';
import { changeDataset, readDataset } from '@/mocks/data/store';
import { setUpMockApi, type Caller, testBrowser } from './mock-api';
import { put } from './phase-03';
import * as p from './phase-09';

setUpMockApi();
const { changesNothing, get, head, jahangir, key, ok, post, selina, step, taka, teacher } = p;

const refusedWith = async (
  answer: Promise<{ status: number; body: object }>,
  status: number,
  fields?: Record<string, string>,
) => {
  const got = await changesNothing(() => answer);
  expect(got.status, JSON.stringify(got.body)).toBe(status);
  if (fields) expect(got.body).toMatchObject({ fields });
};

/** Gives one person exactly these permissions, whatever their role usually has. */
function only(permissions: string[], role: 'inventory' | 'hr' = 'inventory') {
  changeDataset(testBrowser, 'rajarbag', (data) => {
    data.roleOverrides = { ...data.roleOverrides, [role]: permissions as never };
  });
}

describe('nobody decides about their own work', () => {
  it('refuses the one who asked, chose, ordered or recorded', async () => {
    const everything = [...roleTemplates.school_admin];
    only(everything);
    const own = { decision: 'self' };
    const asked = await p.submitted();
    await refusedWith(
      p.decide(`/procurement/requisitions/${asked.id}`, asked.version, 'approved', selina),
      409,
      own,
    );
    const order = await p.ordered();
    const goods = await ok(p.receive(order, 60), 201);
    const claimed = await ok(p.claim(order, 60, 138), 201);
    await refusedWith(p.accept(claimed, 60, 'order', {}, selina), 409, own);
    const back = await ok(
      post(
        '/procurement/returns',
        {
          deliveryId: goods.id,
          reason: 'Torn',
          lines: [{ deliveryLineId: goods.lines[0]!.id, quantity: 1 }],
          submissionKey: key(),
        },
        selina,
      ),
      201,
    );
    await refusedWith(
      p.decide(`/procurement/returns/${back.id}`, back.version, 'approved', selina),
      409,
      own,
    );
    const waiting = p.store().adjustments.find((row) => row.status === 'requested')!;
    await refusedWith(
      p.decide(`/inventory/adjustments/${waiting.id}`, waiting.version, 'approved', selina),
      409,
      own,
    );
    const back2 = p.store().saleReturns.find((row) => row.status === 'requested')!;
    await refusedWith(
      p.decide(`/store/returns/${back2.id}`, back2.version, 'approved', selina),
      409,
      own,
    );
  });

  it('keeps an approver from choosing the supplier for a request of their own', async () => {
    const draft = await ok(post('/procurement/requisitions', p.requisition(), head), 201);
    const asked = await ok(
      step(`/procurement/requisitions/${draft.id}/submission`, draft.version, {}, head),
    );
    await refusedWith(
      p.decide(`/procurement/requisitions/${asked.id}`, asked.version, 'approved', head),
      409,
      { decision: 'self' },
    );
  });

  it('keeps whoever approved an invoice from paying it', async () => {
    const { invoice } = await p.bought();
    await refusedWith(p.pay(invoice, taka(100), head), 409, { decision: 'self_payment' });
    expect((await p.pay(invoice, taka(100), jahangir)).status).toBe(200);
  });
});

describe('every step needs the one before it', () => {
  it('a refused request goes no further', async () => {
    const asked = await p.submitted();
    const path = `/procurement/requisitions/${asked.id}`;
    await refusedWith(p.decide(path, asked.version, 'rejected', head, { note: ' ' }), 422, {
      note: 'required',
    });
    const refused = await ok(p.decide(path, asked.version, 'rejected', head, { note: 'Not now' }));
    expect(refused).toMatchObject({ status: 'rejected' });
    expect(refused.history.at(-1)).toMatchObject({ action: 'rejected', note: 'Not now' });
    await refusedWith(
      post(
        '/procurement/quotation-requests',
        {
          requisitionId: asked.id,
          supplierIds: [p.supplierId('Demo Book Centre')],
          closesOn: '2026-11-20',
          note: '',
          submissionKey: key(),
        },
        selina,
      ),
      409,
      { requisitionId: 'not_approved' },
    );
    await refusedWith(p.decide(path, refused.version), 409, { status: 'state' });
  });

  it('an order needs an approved choice, and goods need an approved order', async () => {
    const open = await p.invited();
    const order = (id: string) =>
      post(
        '/procurement/orders',
        {
          quotationRequestId: id,
          locationId: p.shop(),
          expectedOn: '2026-11-25',
          note: '',
          submissionKey: key(),
        },
        selina,
      );
    await refusedWith(order(open.id), 409, { quotationRequestId: 'not_approved' });
    const from = await p.chosen();
    const draft: PurchaseOrder = await ok(order(from.id), 201);
    await refusedWith(order(from.id), 409, { quotationRequestId: 'in_use' });
    await refusedWith(p.receive(draft, 1), 409, { orderId: 'not_approved' });
    await refusedWith(p.claim(draft, 1, 138), 409, { orderId: 'not_approved' });
  });

  it('a payment needs an approved invoice, a debt and money in the account', async () => {
    const order = await p.ordered();
    await ok(p.receive(order, 60), 201);
    const claimed = await ok(p.claim(order, 60, 138), 201);
    await refusedWith(p.pay(claimed, 100), 409, { status: 'not_approved' });
    const invoice = await ok(p.accept(claimed));
    await refusedWith(p.pay(invoice, invoice.dueMinor + 1), 409, { amountMinor: 'above_due' });
    const cash = await p.balance('1000');
    if (cash < invoice.dueMinor) {
      await refusedWith(p.pay(invoice, invoice.dueMinor, jahangir, { from: 'cash' }), 409, {
        amountMinor: 'not_enough_money',
      });
    }
  });
});

describe('the same thing twice', () => {
  it('is answered with the first result, and another request under its key is refused', async () => {
    const order = await p.ordered();
    const body = p.delivery(order, 20);
    const first = await ok(post('/procurement/deliveries', body, selina), 201);
    const again = await changesNothing(() => post('/procurement/deliveries', body, selina));
    expect(again.body.id).toBe(first.id);
    const other = await changesNothing(() =>
      post(
        '/procurement/deliveries',
        { ...body, lines: [{ ...body.lines[0]!, accepted: 21 }] },
        selina,
      ),
    );
    expect(other.status).toBe(409);
    // The same paper of the supplier under a new key is the same delivery.
    const now = await p.orderOf(order.id);
    await refusedWith(
      post(
        '/procurement/deliveries',
        { ...p.delivery(now, 20), deliveryNote: body.deliveryNote.toLowerCase() },
        selina,
      ),
      409,
      { deliveryNote: 'duplicate' },
    );
    expect((await p.level(p.maths)).item.notValued).toBe(20);
  });

  it('never invoices, pays or sells the same goods again', async () => {
    const { order, invoice } = await p.bought();
    const second = await ok(p.claim(order, 60, 138), 201);
    expect(second.lines[0].problems).toEqual(['quantity']);
    await refusedWith(p.accept(second), 409, { 'lines.0.quantity': 'above_received' });
    const { supplierNumber } = invoice;
    await refusedWith(p.claim(order, 1, 138, { supplierNumber }), 409, {
      supplierNumber: 'duplicate',
    });
    const payment = {
      version: invoice.version,
      submissionKey: key(),
      amountMinor: invoice.dueMinor,
      from: 'bank',
      reference: 'CHQ',
    };
    const path = `/procurement/invoices/${invoice.id}/payments`;
    await ok(post(path, payment, jahangir));
    await changesNothing(() => ok(post(path, payment, jahangir)));
    expect((await post(path, { ...payment, submissionKey: key() }, jahangir)).status).toBe(409);
    const body = p.sale(p.maths, 2);
    const sold = await ok(post('/store/sales', body, selina), 201);
    const same = await changesNothing(() => post('/store/sales', body, selina));
    expect(same.body.id).toBe(sold.id);
    await p.storeAgrees();
  });

  it('keeps an older page from overwriting a newer decision', async () => {
    const asked = await p.submitted();
    await ok(p.decide(`/procurement/requisitions/${asked.id}`, asked.version));
    const late = await changesNothing(() =>
      p.decide(`/procurement/requisitions/${asked.id}`, asked.version, 'rejected'),
    );
    expect(late.status).toBe(409);
  });
});

describe('quantities', () => {
  it('never pass the order, also with goods that were refused', async () => {
    const order = await p.ordered();
    const over = { 'lines.0.accepted': 'above_ordered' };
    await refusedWith(p.receive(order, 61), 409, over);
    await refusedWith(p.receive(order, 59, { rejected: 2 }), 409, over);
    await refusedWith(p.receive(order, 0), 422, { lines: 'nothing_chosen' });
    await ok(p.receive(order, 58, { rejected: 2 }), 201);
    // The two refused ones may be replaced.
    const now = await p.orderOf(order.id);
    expect(now.lines[0]!.outstanding).toBe(2);
    await ok(p.receive(now, 2), 201);
    await refusedWith(p.receive(await p.orderOf(order.id), 1), 409, over);
  });

  it('that are not whole and positive are refused everywhere', async () => {
    const order = await p.ordered();
    for (const wrong of [-1, 1.5, '3', null]) {
      expect((await changesNothing(() => p.receive(order, wrong as number))).status).toBe(422);
      expect((await changesNothing(() => p.sell(p.maths, wrong as number))).status).toBe(422);
    }
    expect((await changesNothing(() => p.sell(p.maths, 0))).status).toBe(422);
  });
});

describe('the counter', () => {
  it('sells what is there, at the price of the school', async () => {
    const { available } = await p.at(p.maths, p.shop());
    await refusedWith(p.sell(p.maths, available + 1), 409, {
      'lines.0.quantity': 'not_enough_stock',
    });
    const cheap = p.sale(p.maths, 1);
    cheap.lines[0]!.unitPriceMinor -= 100;
    await refusedWith(post('/store/sales', cheap, selina), 409, {
      'lines.0.unitPriceMinor': 'price_changed',
    });
    await refusedWith(p.sell('OF-A4-80', 1), 422, { 'lines.0.itemId': 'not_for_sale' });
    await refusedWith(p.sell(p.maths, 1, { receivedMinor: 100 }), 422, {
      receivedMinor: 'not_enough_received',
    });
    await refusedWith(p.sell(p.maths, 1, { studentId: 'std_meghna_s001' }), 422, {
      studentId: 'unknown',
    });
  });

  it('does not sell goods whose cost nobody has agreed yet', async () => {
    const { available } = await p.at(p.maths, p.shop());
    await ok(p.receive(await p.ordered(), 60), 201);
    await refusedWith(p.sell(p.maths, available + 1), 409, {
      'lines.0.quantity': 'not_enough_stock',
    });
  });

  it('gives a small discount alone and a large one only with authority', async () => {
    const off = (discountMinor: number, caller?: Caller, discountReason = 'Two children') =>
      p.sell(p.maths, 1, { discountMinor, discountReason }, caller);
    await refusedWith(off(taka(18) + 1), 409, { discountMinor: 'discount_limit' });
    await refusedWith(off(taka(18), selina, ''), 422, { discountReason: 'required' });
    await refusedWith(off(taka(180), head), 422, { discountMinor: 'above_total' });
    expect((await ok(off(taka(18)), 201)).totalMinor).toBe(taka(162));
    expect((await ok(off(taka(90), head), 201)).totalMinor).toBe(taka(90));
    await p.storeAgrees();
  });

  it('reserves goods for a payment on its way, and shows no sale until it arrives', async () => {
    const money = await p.balance('4200');
    const { available, onHand } = await p.at(p.maths, p.shop());
    const online = { method: 'bkash', receivedMinor: null };
    const sold = await ok(p.sell(p.maths, available, online), 201);
    expect(sold).toMatchObject({ status: 'pending', receiptNumber: null, completedAt: null });
    expect(await p.at(p.maths, p.shop())).toMatchObject({ onHand, available: 0 });
    await refusedWith(p.sell(p.maths, 1), 409, { 'lines.0.quantity': 'not_enough_stock' });
    expect(await p.balance('4200')).toBe(money);
    await refusedWith(p.giveBack(sold, 1), 409, { status: 'not_paid' });

    const answer = (row: Sale, outcome: string) =>
      step(`/store/sales/${row.id}/payment`, row.version, { outcome });
    const failed = await ok(answer(sold, 'declined'));
    expect(failed).toMatchObject({ status: 'failed', receiptNumber: null });
    expect(await p.at(p.maths, p.shop())).toMatchObject({ onHand, available });
    await refusedWith(answer(failed, 'paid'), 409, { status: 'state' });
    expect(await p.balance('4200')).toBe(money);

    const second = await ok(p.sell(p.maths, 1, online), 201);
    const paid = await ok(answer(second, 'paid'));
    expect(paid.status).toBe('completed');
    expect(await p.balance('4200')).toBe(money + taka(180));
    const third = await ok(p.sell(p.maths, 1, online), 201);
    await ok(step(`/store/sales/${third.id}/cancellation`, third.version));
    expect((await p.at(p.maths, p.shop())).reserved).toBe(0);
    await p.storeAgrees();
  });

  it('takes back what was sold and no more, counting requests that still wait', async () => {
    const sold = await ok(p.sell(p.maths, 3), 201);
    await refusedWith(p.giveBack(sold, 4), 409, { 'lines.0.quantity': 'above_sold' });
    const first = await ok(p.giveBack(sold, 2, 'damaged'), 201);
    await refusedWith(p.giveBack(sold, 2), 409, { 'lines.0.quantity': 'above_sold' });
    const { onHand } = await p.at(p.maths, p.shop());
    const cost = await p.balance('5200');
    await ok(p.decide(`/store/returns/${first.id}`, first.version));
    // The money goes back. The damaged books do not become stock again.
    expect((await p.at(p.maths, p.shop())).onHand).toBe(onHand);
    expect(await p.balance('5200')).toBe(cost);
    await p.storeAgrees();
  });

  it('voids a whole sale on its own day only', async () => {
    const cancel = (id: string) =>
      post(
        `/store/sales/${id}/returns`,
        { kind: 'void', reason: 'Wrong customer', lines: [], submissionKey: key() },
        selina,
      );
    const old = p.store().sales.find((row) => row.at.startsWith('2026-11-03'))!;
    await refusedWith(cancel(old.id), 409, { kind: 'not_today' });
    const sold = await ok(p.sell(p.maths, 3), 201);
    const revenue = await p.balance('4200');
    const asked = await ok(cancel(sold.id), 201);
    await ok(p.decide(`/store/returns/${asked.id}`, asked.version));
    expect((await ok(get(`/store/sales/${sold.id}`, selina))).status).toBe('voided');
    expect(await p.balance('4200')).toBe(revenue - sold.totalMinor);
    await p.storeAgrees();
  });
});

describe('who may do what', () => {
  const reads = [
    '/inventory/overview',
    '/inventory/items',
    '/inventory/movements',
    '/inventory/adjustments',
    '/inventory/approvals',
    '/inventory/report',
    '/inventory/setup',
    '/procurement/requisitions',
    '/procurement/quotation-requests',
    '/procurement/orders',
    '/procurement/deliveries',
    '/procurement/invoices',
    '/procurement/suppliers',
    '/procurement/returns',
    '/procurement/payable-adjustments',
    '/procurement/report',
    '/store/catalog',
    '/store/students?q=ta',
    '/store/sales',
    '/store/returns',
    '/store/report',
  ];
  it.each(reads)('GET %s is closed to teachers, families and strangers', async (path) => {
    expect((await get(path, {})).status).toBe(401);
    for (const account of ['usr_nasrin', 'usr_tahmid', 'usr_shirin']) {
      expect((await get(path, { account })).status, account).toBe(403);
    }
  });

  it('accounts see purchases and pay, but neither approve, order, adjust nor sell', async () => {
    const { invoice } = await p.bought();
    expect((await get('/procurement/invoices', jahangir)).status).toBe(200);
    expect((await get('/inventory/items', jahangir)).status).toBe(403);
    const asked = await p.submitted();
    const requests: Promise<{ status: number }>[] = [
      p.decide(`/procurement/requisitions/${asked.id}`, asked.version, 'approved', jahangir),
      p.accept(invoice, 1, 'order', {}, jahangir),
      p.sell(p.maths, 1, {}, jahangir),
      post('/procurement/requisitions', p.requisition(), jahangir),
    ];
    for (const answer of requests) expect((await answer).status).toBe(403);
  });

  it('the store keeper neither approves, pays nor refunds', async () => {
    const { invoice } = await p.bought();
    expect((await p.pay(invoice, 100, selina)).status).toBe(403);
    const asked = await p.submitted();
    const path = `/procurement/requisitions/${asked.id}`;
    expect((await p.decide(path, asked.version, 'approved', selina)).status).toBe(403);
    const back = p.store().saleReturns.find((row) => row.status === 'requested')!;
    const refund = p.decide(`/store/returns/${back.id}`, back.version, 'approved', selina);
    expect((await refund).status).toBe(403);
    const row = p.store().adjustments[0]!;
    const adjust = p.decide(`/inventory/adjustments/${row.id}`, row.version, 'approved', selina);
    expect((await adjust).status).toBe(403);
  });

  it('shows where a supplier is paid only to those who pay', async () => {
    const id = p.supplierId('Demo Book Centre');
    const seen = async (caller: Caller): Promise<SupplierDetail['supplier']> =>
      ((await ok(get(`/procurement/suppliers/${id}`, caller))) as SupplierDetail).supplier;
    expect(await seen(selina)).toMatchObject({ payment: null, paymentHidden: true });
    expect((await seen(jahangir)).payment!.accountNumber).toContain('0000');
    const change = (caller: Caller, version: number) =>
      put(
        `/procurement/suppliers/${id}/payment-information`,
        { version, bankName: '', accountName: '', accountNumber: '', mobileNumber: '' },
        caller,
      );
    expect((await change(selina, 1)).status).toBe(403);
    expect((await change(jahangir, 1)).status).toBe(403);
    expect((await change(head, 1)).status).toBe(200);
    // Neither a list nor the history of changes gives the number away.
    const list = JSON.stringify(await ok(get('/procurement/suppliers', selina)));
    expect(list).not.toContain('0000-1111');
  });

  it('a cashier sees the own sales and nothing about purchases or costs', async () => {
    const own = await ok(p.sell(p.maths, 1), 201);
    await ok(p.sell(p.maths, 1, {}, head), 201);
    only([...roleTemplates.cashier]);
    const { items } = await ok(get('/store/sales?pageSize=100', selina));
    expect(items.length).toBeGreaterThan(1);
    expect(items.every((row: Sale) => row.lines.every((line) => line.costMinor === null))).toBe(
      true,
    );
    const other = p.store().sales.find((row) => row.cashierId === 'usr_mahbub')!;
    expect((await get(`/store/sales/${other.id}`, selina)).status).toBe(404);
    expect((await get(`/store/sales/${own.id}`, selina)).status).toBe(200);
    for (const path of ['/store/report', '/inventory/items', '/procurement/suppliers']) {
      expect((await get(path, selina)).status, path).toBe(403);
    }
  });

  it('keeps every school to its own records', async () => {
    const order = p.store().orders[0]!;
    const sold = p.store().sales[0]!;
    const away = { account: 'usr_farhana', tenant: 'meghna' };
    const paths = [
      `/procurement/orders/${order.id}`,
      `/store/sales/${sold.id}`,
      `/inventory/items/${p.itemId(p.maths)}`,
      `/procurement/suppliers/${p.supplierId('Demo Book Centre')}`,
      `/procurement/invoices/${p.store().invoices[0]!.id}`,
    ];
    for (const path of paths) expect([401, 403, 404]).toContain((await get(path, away)).status);
    expect((await get(paths[0]!, { ...selina, tenant: 'shapla' })).status).not.toBe(200);
    expect(readDataset(testBrowser, 'shapla').inventory.orders).toEqual([]);
  });

  it('answers a made-up record like one that does not exist', async () => {
    expect((await get('/procurement/orders/po_rajarbag_99999', selina)).status).toBe(404);
    const body = { version: 1, submissionKey: key(), decision: 'approved', note: '' };
    expect((await post('/store/returns/none/decision', body, head)).status).toBe(404);
    expect((await get('/store/sales', teacher)).status).toBe(403);
  });
});

describe('nothing happens by halves', () => {
  it('saves neither stock nor ledger when one line of several is refused', async () => {
    const lines = [p.maths, p.book].map((sku, index) => {
      const item = p.store().items.find((row) => row.sku === sku)!;
      return {
        itemId: item.id,
        quantity: index === 0 ? 1 : 90_000,
        unitPriceMinor: item.priceMinor!,
      };
    });
    await refusedWith(p.sell(p.maths, 1, { lines, receivedMinor: taka(100_000_000) }), 409, {
      'lines.1.quantity': 'not_enough_stock',
    });
    await refusedWith(
      post(
        '/inventory/issues',
        {
          locationId: p.main(),
          department: 'science',
          recipient: 'Lab',
          purpose: 'Test',
          lines: [
            { itemId: p.itemId('LB-TUB-15'), quantity: 1 },
            { itemId: p.itemId('LB-LIT-01'), quantity: 1_000 },
          ],
          submissionKey: key(),
        },
        selina,
      ),
      409,
      { 'lines.1.quantity': 'not_enough_stock' },
    );
    await p.storeAgrees();
  });

  it('checks the stock again when an old request is finally approved', async () => {
    const all = await p.at(p.maths, p.shop());
    const row = await ok(
      post(
        '/inventory/adjustments',
        {
          kind: 'damage',
          locationId: p.shop(),
          reason: 'Wet',
          lines: [{ itemId: p.itemId(p.maths), quantity: -all.available, unitCostMinor: null }],
          submissionKey: key(),
        },
        selina,
      ),
      201,
    );
    await ok(p.sell(p.maths, 1), 201);
    await refusedWith(p.decide(`/inventory/adjustments/${row.id}`, row.version), 409, {
      'lines.0.quantity': 'not_enough_stock',
    });
  });
});
