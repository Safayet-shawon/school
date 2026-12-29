import type {
  DeliveryInput,
  LocalizedText,
  SaleInput,
  StockIssueInput,
  StockTransferInput,
  SupplierInvoiceDecision,
} from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { partOf, returnedCost, takeInOrder } from '@/platform/inventory/costing';
import type { Refusal } from './discipline';
import type { Doing } from './finance';
import type {
  DeliveryRow,
  PayableAdjustmentRow,
  PurchaseOrderRow,
  PurchaseReturnRow,
  SaleReturnRow,
  SaleRow,
  StockAdjustmentRow,
  StockIssueRow,
  StockTransferRow,
  SupplierInvoiceRow,
  SupplierPaymentRow,
} from './inventory-types';
import { payableOf, toInvoiceOf } from './procurement';
import { accountOf, balanceOf, codes, nextDocument } from './ledger';
import {
  accounts,
  choose,
  cr,
  dr,
  hand,
  lastCostOf,
  move,
  newLot,
  outOf,
  stockOf,
  type MovementSource,
} from './stock';
import type { Dataset } from './types';

/**
 * Every event that moves goods or money. Each one writes its stock and its ledger entries in the
 * same change of the records. When any part of it is refused, the request saves nothing at all.
 */
export const no = (field: string, code: string): Refusal => ({ fields: { [field]: code } });
export const isRefusal = (value: object): value is Refusal => 'fields' in value && !('id' in value);

const words = (en: string, bn: string): LocalizedText => ({ en, bn });
const document = (data: Dataset, prefix: string, doing: Doing) => ({
  ...nextDocument(data, prefix, doing.at),
  ...doing,
});

/** Takes goods out, the oldest first, and says what they cost. */
function takeOut(
  data: Dataset,
  kind: 'issue' | 'moved_out' | 'adjustment' | 'sale',
  { itemId, locationId, quantity }: { itemId: string; locationId: string; quantity: number },
  source: MovementSource,
  doing: Doing,
  note = '',
) {
  const taken = choose(data, itemId, locationId, quantity);
  if (!taken) return null;
  move(data, { kind, itemId, locationId, lines: outOf(taken), source, note }, doing);
  return { taken, costMinor: sumOf(taken, (part) => part.valueMinor) };
}

/* --------------------------------------------------------- Inside the school */

export function issueStock(
  data: Dataset,
  input: Omit<StockIssueInput, 'submissionKey'>,
  doing: Doing,
): StockIssueRow | Refusal {
  const head = document(data, 'ISS', doing);
  const source = { kind: 'issue', id: head.id, number: head.number } as const;
  const row: StockIssueRow = {
    ...head,
    locationId: input.locationId,
    department: input.department,
    recipient: input.recipient.trim(),
    purpose: input.purpose.trim(),
    lines: [],
  };
  for (const [index, line] of input.lines.entries()) {
    const out = takeOut(data, 'issue', { ...line, locationId: input.locationId }, source, doing);
    if (!out) return no(`lines.${index}.quantity`, 'not_enough_stock');
    row.lines.push({ id: `${head.id}_${index + 1}`, ...line, costMinor: out.costMinor });
  }
  const cost = sumOf(row.lines, (line) => line.costMinor);
  hand(
    data,
    'stock_issue',
    row.id,
    words(`Goods handed out, ${row.number}`, `পণ্য বিতরণ, ${row.number}`),
    [dr(data, accounts.suppliesUsed, cost), cr(data, accounts.inventory, cost)],
    doing,
  );
  data.inventory.issues.push(row);
  return row;
}

/** The goods keep their cost and their age, so the ledger has nothing to write down. */
export function transferStock(
  data: Dataset,
  input: Omit<StockTransferInput, 'submissionKey'>,
  doing: Doing,
): StockTransferRow | Refusal {
  const head = document(data, 'TRF', doing);
  const source = { kind: 'move', id: head.id, number: head.number } as const;
  const row: StockTransferRow = {
    ...head,
    fromId: input.fromId,
    toId: input.toId,
    note: input.note.trim(),
    lines: [],
  };
  for (const [index, { itemId, quantity }] of input.lines.entries()) {
    const from = { itemId, quantity, locationId: input.fromId };
    const out = takeOut(data, 'moved_out', from, source, doing);
    if (!out) return no(`lines.${index}.quantity`, 'not_enough_stock');
    const lines = out.taken.map(({ lot, ...part }) => {
      const { receivedAt, deliveryLineId, invoiceId } = lot;
      const place = { itemId, locationId: input.toId, valued: true };
      const kept = { receivedAt, deliveryLineId, invoiceId };
      const { id: lotId } = newLot(data, { ...place, ...kept }, doing.at);
      return { lotId, quantity: part.quantity, valueMinor: part.valueMinor };
    });
    move(data, { kind: 'moved_in', itemId, locationId: input.toId, lines, source }, doing);
    row.lines.push({ id: `${head.id}_${index + 1}`, itemId, quantity, costMinor: out.costMinor });
  }
  data.inventory.relocations.push(row);
  return row;
}

/** Carries out a request that somebody else approved. Finds and losses are posted apart. */
export function carryOutAdjustment(
  data: Dataset,
  row: StockAdjustmentRow,
  doing: Doing,
): Refusal | null {
  const source = { kind: 'adjustment', id: row.id, number: row.number } as const;
  let found = 0;
  let lost = 0;
  for (const [index, line] of row.lines.entries()) {
    const { itemId, quantity } = line;
    const { locationId } = row;
    if (quantity < 0) {
      const wanted = { itemId, locationId, quantity: -quantity };
      const out = takeOut(data, 'adjustment', wanted, source, doing, row.reason);
      if (!out) return no(`lines.${index}.quantity`, 'not_enough_stock');
      line.valueMinor = -out.costMinor;
      lost += out.costMinor;
      continue;
    }
    const unit = line.unitCostMinor ?? lastCostOf(data, itemId);
    if (unit === null) return no(`lines.${index}.unitCostMinor`, 'cost_needed');
    const valueMinor = unit * quantity;
    const lot = newLot(data, { itemId, locationId, receivedAt: doing.at, valued: true }, doing.at);
    const lines = [{ lotId: lot.id, quantity, valueMinor }];
    move(data, { kind: 'adjustment', itemId, locationId, lines, source, note: row.reason }, doing);
    line.unitCostMinor = unit;
    line.valueMinor = valueMinor;
    found += valueMinor;
  }
  hand(
    data,
    'stock_adjustment',
    `${row.id}:loss`,
    words(`Stock written off, ${row.number}`, `মজুত থেকে বাদ, ${row.number}`),
    [dr(data, accounts.stockAdjustments, lost), cr(data, accounts.inventory, lost)],
    doing,
  );
  hand(
    data,
    'stock_adjustment',
    `${row.id}:found`,
    words(`Stock found, ${row.number}`, `মজুতে অতিরিক্ত পাওয়া, ${row.number}`),
    [dr(data, accounts.inventory, found), cr(data, accounts.stockAdjustments, found)],
    doing,
  );
  return null;
}

/* ------------------------------------------------------------------- Buying */

/**
 * Accepted goods are in the store from now on, but nobody knows yet what they cost: the lot has
 * no value and cannot leave. Rejected and damaged goods are written down and never become stock.
 */
export function receiveDelivery(
  data: Dataset,
  order: PurchaseOrderRow,
  input: Omit<DeliveryInput, 'submissionKey' | 'version'>,
  doing: Doing,
): DeliveryRow {
  const head = document(data, 'GRN', doing);
  const source = { kind: 'delivery', id: head.id, number: head.number } as const;
  const row: DeliveryRow = {
    ...head,
    orderId: order.id,
    locationId: input.locationId,
    deliveryNote: input.deliveryNote.trim(),
    on: input.on,
    note: input.note.trim(),
    lines: input.lines
      .filter((line) => line.accepted + line.rejected + line.damaged > 0)
      .map((line, index) => ({
        id: `${head.id}_${index + 1}`,
        ...line,
        reason: line.reason.trim(),
        itemId: order.lines.find((item) => item.id === line.orderLineId)!.itemId,
      })),
  };
  data.inventory.deliveries.push(row);
  for (const line of row.lines) {
    if (line.accepted === 0) continue;
    const { itemId } = line;
    const { locationId } = row;
    const lot = newLot(
      data,
      { itemId, locationId, receivedAt: doing.at, valued: false, deliveryLineId: line.id },
      doing.at,
    );
    const lines = [{ lotId: lot.id, quantity: line.accepted, valueMinor: 0 }];
    move(data, { kind: 'receipt', itemId, locationId, lines, source }, doing);
  }
  return row;
}

/**
 * Recognises what is owed. The approved quantity moves from lots without a cost to lots with
 * one, so on hand stays the same and the goods become available. From here on they are worth
 * exactly what the school owes for them.
 */
export function approveInvoice(
  data: Dataset,
  row: SupplierInvoiceRow,
  decided: SupplierInvoiceDecision['lines'],
  doing: Doing,
): Refusal | null {
  const { inventory } = data;
  const order = inventory.orders.find((item) => item.id === row.orderId)!;
  const source = { kind: 'supplier_invoice', id: row.id, number: row.number } as const;
  let owed = 0;
  for (const [index, line] of row.lines.entries()) {
    const choice = decided.find((item) => item.lineId === line.id)!;
    const at = `lines.${index}.quantity`;
    if (choice.quantity > line.quantity) return no(at, 'above_invoice');
    if (choice.quantity > toInvoiceOf(data, order, line.orderLineId)) {
      return no(at, 'above_received');
    }
    const agreed = order.lines.find((item) => item.id === line.orderLineId)!.unitPriceMinor;
    const unit = choice.price === 'order' ? agreed : line.unitPriceMinor;
    line.approvedQuantity = choice.quantity;
    line.approvedUnitMinor = unit;
    if (choice.quantity === 0) continue;
    owed += choice.quantity * unit;
    const came = new Set(
      inventory.deliveries
        .filter((item) => item.orderId === order.id)
        .flatMap((item) => item.lines)
        .filter((item) => item.orderLineId === line.orderLineId)
        .map((item) => item.id),
    );
    const waiting = stockOf(data).lots.filter(
      (lot) => !lot.valued && lot.deliveryLineId !== null && came.has(lot.deliveryLineId),
    );
    const taken = takeInOrder(waiting, choice.quantity);
    if (!taken) return no(at, 'above_received');
    const places = new Set(taken.map((part) => part.lot.locationId));
    for (const locationId of places) {
      const lines = taken
        .filter((part) => part.lot.locationId === locationId)
        .flatMap(({ lot, quantity }) => {
          const { itemId, receivedAt, deliveryLineId } = lot;
          const place = { itemId, locationId, receivedAt, deliveryLineId };
          const valued = newLot(data, { ...place, valued: true, invoiceId: row.id }, doing.at);
          return [
            { lotId: lot.id, quantity: -quantity, valueMinor: 0 },
            { lotId: valued.id, quantity, valueMinor: quantity * unit },
          ];
        });
      move(data, { kind: 'valuation', itemId: line.itemId, locationId, lines, source }, doing);
    }
  }
  if (owed === 0) return no('lines', 'nothing_chosen');
  hand(
    data,
    'supplier_invoice',
    row.id,
    words(
      `Goods from a supplier, ${row.number}, invoice ${row.supplierNumber}`,
      `সরবরাহকারীর পণ্য, ${row.number}, ইনভয়েস ${row.supplierNumber}`,
    ),
    [dr(data, accounts.inventory, owed), cr(data, accounts.suppliersPayable, owed)],
    doing,
  );
  return null;
}

export function paySupplier(
  data: Dataset,
  invoice: SupplierInvoiceRow,
  input: { amountMinor: number; from: 'cash' | 'bank'; reference: string },
  doing: Doing,
): Refusal | null {
  if (input.amountMinor > payableOf(data, invoice).dueMinor) return no('amountMinor', 'above_due');
  const code = input.from === 'cash' ? codes.cash : codes.bank;
  if (input.amountMinor > balanceOf(data, accountOf(data, code).id)) {
    return no('amountMinor', 'not_enough_money');
  }
  const head = document(data, 'SPY', doing);
  const journal = hand(
    data,
    'supplier_payment',
    head.id,
    words(
      `Paid to a supplier, ${head.number}, for ${invoice.number}`,
      `সরবরাহকারীকে পরিশোধ, ${head.number}, ${invoice.number} বাবদ`,
    ),
    [dr(data, accounts.suppliersPayable, input.amountMinor), cr(data, code, input.amountMinor)],
    doing,
  )!;
  const row: SupplierPaymentRow = {
    ...head,
    invoiceId: invoice.id,
    supplierId: invoice.supplierId,
    amountMinor: input.amountMinor,
    from: input.from,
    reference: input.reference.trim(),
    journalId: journal.id,
  };
  data.inventory.payments.push(row);
  return null;
}

/** What came with one line of a delivery and is still at the place it came to. */
export function stillThere(data: Dataset, delivery: DeliveryRow, deliveryLineId: string) {
  const { lots, reserved } = stockOf(data);
  const own = lots.filter(
    (lot) => lot.deliveryLineId === deliveryLineId && lot.locationId === delivery.locationId,
  );
  const itemId = delivery.lines.find((line) => line.id === deliveryLineId)!.itemId;
  // Goods in an open sale are promised to somebody, so they do not go back to the supplier.
  const held = reserved.get(`${itemId} ${delivery.locationId}`) ?? 0;
  const valued = sumOf(
    lots.filter(
      (lot) => lot.valued && lot.itemId === itemId && lot.locationId === delivery.locationId,
    ),
    (lot) => lot.quantity,
  );
  const mine = sumOf(own, (lot) => (lot.valued ? lot.quantity : 0));
  const unvalued = sumOf(own, (lot) => (lot.valued ? 0 : lot.quantity));
  // First what has no cost yet: nothing was owed for it, so nothing has to be credited.
  const ordered = [...own.filter((lot) => !lot.valued), ...own.filter((lot) => lot.valued)];
  return { lots: ordered, quantity: unvalued + Math.min(mine, Math.max(0, valued - held)) };
}

/** Goods leave at the cost they came with, and the school owes that much less for them. */
export function sendBack(data: Dataset, row: PurchaseReturnRow, doing: Doing): Refusal | null {
  const delivery = data.inventory.deliveries.find((item) => item.id === row.deliveryId)!;
  const source = { kind: 'purchase_return', id: row.id, number: row.number } as const;
  const credits = new Map<string, number>();
  for (const [index, line] of row.lines.entries()) {
    const there = stillThere(data, delivery, line.deliveryLineId);
    const taken = line.quantity <= there.quantity ? takeInOrder(there.lots, line.quantity) : null;
    if (!taken) return no(`lines.${index}.quantity`, 'not_enough_stock');
    const { itemId } = line;
    const { locationId } = delivery;
    const note = row.reason;
    move(
      data,
      { kind: 'purchase_return', itemId, locationId, lines: outOf(taken), source, note },
      doing,
    );
    line.unvalued = sumOf(taken, (part) => (part.lot.valued ? 0 : part.quantity));
    line.valueMinor = sumOf(taken, (part) => part.valueMinor);
    for (const { lot, valueMinor } of taken) {
      if (lot.invoiceId) credits.set(lot.invoiceId, (credits.get(lot.invoiceId) ?? 0) + valueMinor);
    }
  }
  row.credits = [...credits].map(([invoiceId, amountMinor]) => ({ invoiceId, amountMinor }));
  const total = sumOf(row.credits, (credit) => credit.amountMinor);
  hand(
    data,
    'purchase_return',
    row.id,
    words(`Goods sent back, ${row.number}`, `পণ্য ফেরত পাঠানো, ${row.number}`),
    [dr(data, accounts.suppliersPayable, total), cr(data, accounts.inventory, total)],
    doing,
  );
  return null;
}

/** A price reduction or an extra charge that was agreed later. It never changes a lot. */
export function correctPayable(
  data: Dataset,
  row: PayableAdjustmentRow,
  doing: Doing,
): Refusal | null {
  const invoice = data.inventory.invoices.find((item) => item.id === row.invoiceId)!;
  if (row.direction === 'less' && row.amountMinor > payableOf(data, invoice).dueMinor) {
    return no('amountMinor', 'above_due');
  }
  const owed = accounts.suppliersPayable;
  const other = accounts.stockAdjustments;
  const [to, from] = row.direction === 'less' ? [owed, other] : [other, owed];
  hand(
    data,
    'supplier_adjustment',
    row.id,
    words(
      `Correction of ${invoice.number}, ${row.number}`,
      `${invoice.number} সংশোধন, ${row.number}`,
    ),
    [dr(data, to, row.amountMinor), cr(data, from, row.amountMinor)],
    doing,
  );
  return null;
}

/* ------------------------------------------------------------------ Selling */

export const saleTotal = (row: Pick<SaleRow, 'lines'>) =>
  sumOf(row.lines, (line) => line.quantity * line.unitPriceMinor - line.discountMinor);

/** Writes a sale down. Until the money is there it only reserves the goods. */
export function openSale(
  data: Dataset,
  input: Pick<
    SaleInput,
    'locationId' | 'studentId' | 'customerName' | 'discountReason' | 'method' | 'receivedMinor'
  >,
  lines: { itemId: string; quantity: number; unitPriceMinor: number; discountMinor: number }[],
  doing: Doing,
): SaleRow | Refusal {
  const { id, number } = nextDocument(data, 'SALE', doing.at);
  for (const [index, line] of lines.entries()) {
    if (!choose(data, line.itemId, input.locationId, line.quantity)) {
      return no(`lines.${index}.quantity`, 'not_enough_stock');
    }
  }
  const row: SaleRow = {
    id,
    version: 1,
    number,
    ...input,
    customerName: input.customerName.trim(),
    discountReason: input.discountReason.trim(),
    at: doing.at,
    cashierId: doing.byId,
    lines: lines.map((line, index) => ({ id: `${id}_${index + 1}`, ...line, taken: [] })),
    status: 'pending',
    completedAt: null,
    receiptNumber: null,
  };
  data.inventory.sales.push(row);
  return row;
}

/** The money is there: the goods leave, the receipt gets its number and the ledger both sides. */
export function completeSale(data: Dataset, row: SaleRow, doing: Doing): Refusal | null {
  row.status = 'completed';
  row.completedAt = doing.at;
  row.receiptNumber = nextDocument(data, 'SRC', doing.at).number;
  const source = { kind: 'sale', id: row.id, number: row.number } as const;
  for (const [index, line] of row.lines.entries()) {
    const out = takeOut(data, 'sale', { ...line, locationId: row.locationId }, source, doing);
    if (!out) return no(`lines.${index}.quantity`, 'not_enough_stock');
    line.taken = out.taken.map(({ lot, quantity, valueMinor }) => ({
      lotId: lot.id,
      receivedAt: lot.receivedAt,
      quantity,
      valueMinor,
    }));
  }
  const total = saleTotal(row);
  const cost = sumOf(row.lines, (line) => sumOf(line.taken, (part) => part.valueMinor));
  hand(
    data,
    'store_sale',
    `${row.id}:revenue`,
    words(`Store sale ${row.number}`, `স্টোরের বিক্রি ${row.number}`),
    [dr(data, saleMoney(row), total), cr(data, accounts.storeSales, total)],
    doing,
  );
  hand(
    data,
    'store_sale',
    `${row.id}:cost`,
    words(`Cost of store sale ${row.number}`, `স্টোরের বিক্রি ${row.number}-এর ক্রয়মূল্য`),
    [dr(data, accounts.goodsSold, cost), cr(data, accounts.inventory, cost)],
    doing,
  );
  return null;
}

/**
 * Cash goes to the drawer. Every other way of the counter is paid out to the school bank account
 * directly. It stays away from the clearing accounts, which belong to the reconciliation of fees.
 */
export const saleMoney = ({ method }: Pick<SaleRow, 'method'>) =>
  method === 'cash' ? codes.cash : codes.bank;

/** How much of a sold line came back already, counting only what was approved. */
export const returnedOf = (data: Dataset, saleLineId: string, { waiting = false } = {}) =>
  sumOf(
    data.inventory.saleReturns
      .filter((row) => row.status === 'approved' || (waiting && row.status === 'requested'))
      .flatMap((row) => row.lines)
      .filter((line) => line.saleLineId === saleLineId),
    (line) => line.quantity,
  );

/** What a part of a sold line is paid back with, its share of the discount taken off. */
export const refundFor = (line: SaleRow['lines'][number], before: number, quantity: number) =>
  partOf(line.quantity * line.unitPriceMinor - line.discountMinor, line.quantity, before, quantity);

/**
 * Pays the money back and takes good items in again at the cost they left with. A damaged item
 * does not become stock: its cost stays where it is, a loss of the store.
 */
export function takeBack(data: Dataset, row: SaleReturnRow, doing: Doing): Refusal | null {
  const sale = data.inventory.sales.find((item) => item.id === row.saleId)!;
  const source = { kind: 'sale_return', id: row.id, number: row.number } as const;
  // Counted again from what was approved until now, so all parts add up to what was paid.
  for (const line of row.lines) {
    const sold = sale.lines.find((item) => item.id === line.saleLineId)!;
    line.amountMinor = refundFor(sold, returnedOf(data, sold.id), line.quantity);
  }
  const total = sumOf(row.lines, (line) => line.amountMinor);
  const money = saleMoney(sale);
  if (total > balanceOf(data, accountOf(data, money).id)) {
    return no('amountMinor', 'not_enough_money');
  }
  const { locationId } = sale;
  for (const [index, line] of row.lines.entries()) {
    const sold = sale.lines.find((item) => item.id === line.saleLineId)!;
    const back = returnedCost(sold.taken, returnedOf(data, sold.id), line.quantity);
    if (!back) return no(`lines.${index}.quantity`, 'above_sold');
    line.costMinor = sumOf(back, (part) => part.valueMinor);
    if (line.condition === 'damaged') continue;
    const { itemId } = line;
    const lines = back.map(({ from, quantity, valueMinor }) => {
      const { receivedAt } = from;
      const lot = newLot(data, { itemId, locationId, receivedAt, valued: true }, doing.at);
      return { lotId: lot.id, quantity, valueMinor };
    });
    move(data, { kind: 'sale_return', itemId, locationId, lines, source, note: row.reason }, doing);
  }
  const cost = sumOf(row.lines, (line) => (line.condition === 'good' ? line.costMinor : 0));
  hand(
    data,
    'store_return',
    `${row.id}:refund`,
    words(
      `Paid back ${row.number} for ${sale.number}`,
      `${sale.number} বাবদ টাকা ফেরত, ${row.number}`,
    ),
    [dr(data, accounts.storeSales, total), cr(data, money, total)],
    doing,
  );
  hand(
    data,
    'store_return',
    `${row.id}:cost`,
    words(`Goods back in stock, ${row.number}`, `পণ্য আবার মজুতে, ${row.number}`),
    [dr(data, accounts.inventory, cost), cr(data, accounts.goodsSold, cost)],
    doing,
  );
  return null;
}
