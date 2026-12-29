import { expect } from 'vitest';
import type {
  Delivery,
  LedgerAccountList,
  PurchaseOrder,
  QuotationRequest,
  Requisition,
  Sale,
  SaleReturn,
  SpendingReport,
  StockItemDetail,
  StockReport,
  StoreReport,
  SupplierInvoice,
} from '@/api/types';
import { stockOf } from '@/mocks/data/stock';
import type { Caller } from './mock-api';
import { get, post } from './phase-03';
import { changesNothing, head, jahangir, key, ledger, ok, records } from './phase-08';

export { changesNothing, get, head, jahangir, key, ok, post, records };

/** Keeps the store, buys and sells. Decides about nothing. */
export const selina = { account: 'usr_selina' };
/** Has work in the school, and nothing to do with goods or money. */
export const teacher = { account: 'usr_nasrin' };

export const taka = (amount: number) => amount * 100;
export const store = () => records().inventory;
export const itemId = (sku: string) => store().items.find((row) => row.sku === sku)!.id;
export const maths = 'BK-MAT-09';
export const book = 'ST-EXB-120';
export const main = () => store().locations[0]!.id;
export const shop = () => store().locations[1]!.id;
export const supplierId = (name: string) =>
  store().suppliers.find((row) => row.name.en === name)!.id;

export const step = (path: string, version: number, more: object = {}, caller: Caller = selina) =>
  post(path, { version, submissionKey: key(), ...more }, caller);
export const decide = (
  path: string,
  version: number,
  decision: 'approved' | 'rejected' = 'approved',
  caller: Caller = head,
  more: object = {},
) => step(`${path}/decision`, version, { decision, note: 'Checked', ...more }, caller);

export const level = async (sku: string, caller: Caller = selina): Promise<StockItemDetail> =>
  ok(get(`/inventory/items/${itemId(sku)}`, caller));
export const at = async (sku: string, locationId: string) => {
  const { places } = await level(sku);
  return (
    places.find((row) => row.location.id === locationId) ?? {
      onHand: 0,
      available: 0,
      reserved: 0,
      notValued: 0,
    }
  );
};
export const balance = async (code: string) => {
  const { accounts }: LedgerAccountList = await ledger();
  return accounts.find((row) => row.code === code)!.balanceMinor;
};

/* ------------------------------------------------------------ Whole purchases */

export const requisition = (sku = maths, quantity = 60, estimate = 145) => ({
  department: 'shop',
  costCentre: 'SHOP',
  purpose: 'Class nine asks for more',
  neededOn: '2026-12-01',
  lines: [{ itemId: itemId(sku), quantity, estimatedUnitMinor: taka(estimate) }],
  submissionKey: key(),
});
export async function submitted(sku?: string, quantity?: number): Promise<Requisition> {
  const draft = await ok(
    post('/procurement/requisitions', requisition(sku, quantity), selina),
    201,
  );
  return ok(step(`/procurement/requisitions/${draft.id}/submission`, draft.version));
}
export async function invited(sku?: string, quantity?: number): Promise<QuotationRequest> {
  const asked = await submitted(sku, quantity);
  const approved = await ok(decide(`/procurement/requisitions/${asked.id}`, asked.version));
  return ok(
    post(
      '/procurement/quotation-requests',
      {
        requisitionId: approved.id,
        supplierIds: [supplierId('Demo Book Centre'), supplierId('Demo Paper House')],
        closesOn: '2026-11-20',
        note: '',
        submissionKey: key(),
      },
      selina,
    ),
    201,
  );
}
export const quote = (row: QuotationRequest, supplier: string, price: number, more: object = {}) =>
  step(`/procurement/quotation-requests/${row.id}/quotations`, row.version, {
    supplierId: supplierId(supplier),
    reference: `Q-${price}`,
    lines: row.lines.map((line) => ({ itemId: line.item.id, unitPriceMinor: taka(price) })),
    deliveryDays: 5,
    quality: 4,
    terms: 'Payment in 30 days',
    validUntil: '2026-12-31',
    ...more,
  });
export async function chosen(sku?: string, quantity?: number, price = 138) {
  let row = await invited(sku, quantity);
  row = await ok(quote(row, 'Demo Book Centre', price));
  row = await ok(quote(row, 'Demo Paper House', price + 7, { quality: 5 }));
  row = await ok(
    step(`/procurement/quotation-requests/${row.id}/selection`, row.version, {
      quotationId: row.quotations.find((item) => item.supplier.name.en === 'Demo Book Centre')!.id,
      justification: 'The lowest price for the same book',
    }),
  );
  return ok(
    decide(`/procurement/quotation-requests/${row.id}`, row.version),
  ) as Promise<QuotationRequest>;
}
/** An order that was approved and sent. */
export async function ordered(sku?: string, quantity?: number, price?: number) {
  const from = await chosen(sku, quantity, price);
  let row: PurchaseOrder = await ok(
    post(
      '/procurement/orders',
      {
        quotationRequestId: from.id,
        locationId: shop(),
        expectedOn: '2026-11-25',
        note: '',
        submissionKey: key(),
      },
      selina,
    ),
    201,
  );
  row = await ok(step(`/procurement/orders/${row.id}/submission`, row.version));
  row = await ok(decide(`/procurement/orders/${row.id}`, row.version));
  row = await ok(step(`/procurement/orders/${row.id}/dispatch`, row.version));
  return row;
}
export const orderOf = (id: string): Promise<PurchaseOrder> =>
  ok(get(`/procurement/orders/${id}`, selina));

let papers = 0;
export const delivery = (
  row: PurchaseOrder,
  accepted: number,
  { rejected = 0, damaged = 0, ...more }: Record<string, unknown> = {},
) => ({
  orderId: row.id,
  version: row.version,
  locationId: row.location.id,
  deliveryNote: `DN-TEST-${(papers += 1)}`,
  on: '2026-11-17',
  note: '',
  lines: [
    {
      orderLineId: row.lines[0]!.id,
      accepted,
      rejected,
      damaged,
      reason: rejected || damaged ? 'Wet' : '',
    },
  ],
  submissionKey: key(),
  ...more,
});
export const receive = (row: PurchaseOrder, accepted: number, more?: Record<string, unknown>) =>
  post('/procurement/deliveries', delivery(row, accepted, more), selina) as Promise<{
    status: number;
    body: Delivery;
  }>;
export const claim = (row: PurchaseOrder, quantity: number, price: number, more: object = {}) =>
  post(
    '/procurement/invoices',
    {
      orderId: row.id,
      supplierNumber: `BILL-${(papers += 1)}`,
      on: '2026-11-17',
      dueOn: '2026-12-17',
      lines: [{ orderLineId: row.lines[0]!.id, quantity, unitPriceMinor: taka(price) }],
      submissionKey: key(),
      ...more,
    },
    selina,
  );
export const accept = (
  row: SupplierInvoice,
  quantity = row.lines[0]!.quantity,
  price: 'order' | 'invoice' = 'order',
  more: object = {},
  caller: Caller = head,
) =>
  decide(`/procurement/invoices/${row.id}`, row.version, 'approved', caller, {
    lines: [{ lineId: row.lines[0]!.id, quantity, price }],
    ...more,
  });
export const pay = (
  row: SupplierInvoice,
  amountMinor: number,
  caller: Caller = jahangir,
  more: object = {},
) =>
  step(
    `/procurement/invoices/${row.id}/payments`,
    row.version,
    { amountMinor, from: 'bank', reference: 'CHQ-TEST', ...more },
    caller,
  );
export const invoiceOf = (id: string): Promise<SupplierInvoice> =>
  ok(get(`/procurement/invoices/${id}`, selina));

/** Everything up to an approved invoice, for one item. */
export async function bought(sku?: string, quantity = 60, price = 138) {
  const order = await ordered(sku, quantity, price);
  const goods = await ok(receive(order, quantity), 201);
  const waiting = await ok(claim(order, quantity, price), 201);
  const invoice: SupplierInvoice = await ok(accept(waiting));
  return { order: await orderOf(order.id), goods, invoice };
}

/* ------------------------------------------------------------------ The counter */

export const sale = (sku: string, quantity: number, more: object = {}) => {
  const item = store().items.find((row) => row.sku === sku)!;
  return {
    locationId: shop(),
    studentId: null,
    customerName: '',
    lines: [{ itemId: item.id, quantity, unitPriceMinor: item.priceMinor ?? 100 }],
    discountMinor: 0,
    discountReason: '',
    method: 'cash',
    receivedMinor: taka(20_000),
    submissionKey: key(),
    ...more,
  };
};
export const sell = (
  sku: string,
  quantity: number,
  more: object = {},
  caller: Caller = selina,
): Promise<{ status: number; body: Sale }> =>
  post('/store/sales', sale(sku, quantity, more), caller) as never;
export const giveBack = (
  row: Sale,
  quantity: number,
  condition: 'good' | 'damaged' = 'good',
  caller: Caller = selina,
): Promise<{ status: number; body: SaleReturn }> =>
  post(
    `/store/sales/${row.id}/returns`,
    {
      kind: 'return',
      reason: 'Not needed',
      lines: [{ saleLineId: row.lines[0]!.id, quantity, condition }],
      submissionKey: key(),
    },
    caller,
  ) as never;

/* ---------------------------------------------------------- What always holds */

/** Stock, documents and ledger tell one story, whatever happened before. */
export async function storeAgrees() {
  const data = records();
  const { accounts, debitMinor, creditMinor } = await ledger();
  expect(debitMinor).toBe(creditMinor);
  const stock = stockOf(data);
  for (const lot of stock.lots) {
    expect(lot.quantity, lot.id).toBeGreaterThanOrEqual(0);
    expect(lot.valueMinor, lot.id).toBeGreaterThanOrEqual(0);
    if (!lot.valued || lot.quantity === 0) expect(lot.valueMinor, lot.id).toBe(0);
  }
  const report: StockReport = await ok(get('/inventory/report', head));
  const spending: SpendingReport = await ok(get('/procurement/report', head));
  const counter: StoreReport = await ok(get('/store/report?from=2026-01-01', head));
  expect([report.agrees, spending.agrees, counter.agrees]).toEqual([true, true, true]);
  const says = (code: string) => accounts.find((row) => row.code === code)!.balanceMinor;
  expect(report.valueMinor).toBe(says('1200'));
  expect(spending.dueMinor).toBe(says('2000'));
  expect(counter.revenueMinor).toBe(says('4200'));
  expect(counter.costMinor).toBe(says('5200'));
  // One document moves an item at a place once, and posts each of its stages once.
  const { movements } = data.inventory;
  const moved = movements.map((row) =>
    [row.kind, row.source.id, row.itemId, row.locationId].join(),
  );
  expect(new Set(moved).size).toBe(moved.length);
  const posted = data.journals.map((row) => `${row.source} ${row.sourceId}`);
  expect(new Set(posted).size).toBe(posted.length);
}
