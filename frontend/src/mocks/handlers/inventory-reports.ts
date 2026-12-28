import type {
  InventoryOverview,
  LocalizedText,
  Session,
  SpendingReport,
  StockLoss,
  StockReport,
  StoreReport,
} from '@/api/types';
import { addUp, sumOf } from '@/platform/finance/money';
import { today } from '../clock';
import type { SaleRow } from '../data/inventory-types';
import { itemRef, itemView, may, outstandingUnits, supplierRef } from '../data/inventory-views';
import { actorName } from '../data/names';
import { orderTotal, payablesOf, statusOfOrder } from '../data/procurement';
import { accounts, ledgerSays, levelOf, stockOf } from '../data/stock';
import { saleTotal } from '../data/stock-work';
import type { Dataset } from '../data/types';

/**
 * Every figure is added up from the documents and set next to what the ledger says about the
 * same thing. `agrees` is a comparison that was really made, never a promise.
 */
const inside = (at: string | null, from: string, to: string) =>
  at !== null && at.slice(0, 10) >= from && at.slice(0, 10) <= to;
const period = (query: URLSearchParams) => {
  const to = query.get('to') ?? today();
  return { from: query.get('from') ?? `${to.slice(0, 7)}-01`, to };
};

export function overviewOf(data: Dataset, session: Session): InventoryOverview {
  const { inventory } = data;
  const stock = stockOf(data);
  const items = inventory.items
    .filter((row) => row.status === 'active')
    .map((row) => itemView(data, stock, row));
  const low = items
    .filter((row) => row.low)
    .sort((a, b) => a.onHand / a.reorderLevel - b.onHand / b.reorderLevel);
  const coming = inventory.orders.filter((row) =>
    ['approved', 'sent', 'partially_received'].includes(statusOfOrder(data, row)),
  );
  const sold = inventory.sales.filter(
    (row) => row.status === 'completed' && row.completedAt!.startsWith(today()),
  );
  return {
    valueMinor: sumOf(stock.lots, (lot) => lot.valueMinor),
    lowCount: low.length,
    low: low.slice(0, 6),
    notValued: sumOf(stock.lots, (lot) => (lot.valued ? 0 : lot.quantity)),
    waiting: inventory.adjustments.filter((row) => row.status === 'requested').length,
    toReceive: coming
      .map((row) => ({
        order: { id: row.id, number: row.number },
        supplier: supplierRef(data, row.supplierId),
        expectedOn: row.expectedOn,
        late: row.expectedOn < today(),
        outstanding: outstandingUnits(data, row),
      }))
      .sort((a, b) => a.expectedOn.localeCompare(b.expectedOn))
      .slice(0, 6),
    toMatch: inventory.invoices.filter((row) => row.decision === 'waiting').length,
    toPayMinor: sumOf(payablesOf(data).invoices, (row) => row.dueMinor),
    openRequisitions: inventory.requisitions.filter((row) => row.status === 'submitted').length,
    sales: {
      count: sold.length,
      totalMinor: sumOf(sold, saleTotal),
      pending: inventory.sales.filter(
        (row) =>
          row.status === 'pending' &&
          (row.cashierId === session.user.id || may(session, 'store.report')),
      ).length,
    },
  };
}

export function stockReportOf(data: Dataset): StockReport {
  const { inventory } = data;
  const stock = stockOf(data);
  const row = (of: { id: string; name: LocalizedText }, lots: typeof stock.lots) => ({
    of: { id: of.id, name: of.name },
    items: new Set(lots.map((lot) => lot.itemId)).size,
    onHand: sumOf(lots, (lot) => lot.quantity),
    notValued: sumOf(lots, (lot) => (lot.valued ? 0 : lot.quantity)),
    valueMinor: sumOf(lots, (lot) => lot.valueMinor),
  });
  const categoryOf = (itemId: string) =>
    inventory.items.find((item) => item.id === itemId)!.categoryId;
  const losses: StockLoss[] = [];
  for (const delivery of inventory.deliveries) {
    for (const line of delivery.lines) {
      for (const what of ['rejected', 'damaged'] as const) {
        if (line[what] === 0) continue;
        losses.push({
          id: `${line.id}_${what}`,
          on: delivery.on,
          item: itemRef(data, line.itemId),
          quantity: line[what],
          what,
          number: delivery.number,
          reason: line.reason,
        });
      }
    }
  }
  for (const adjustment of inventory.adjustments) {
    if (adjustment.kind !== 'damage' || adjustment.status !== 'approved') continue;
    for (const line of adjustment.lines) {
      losses.push({
        id: `${adjustment.id}_${line.itemId}`,
        on: adjustment.decidedAt!.slice(0, 10),
        item: itemRef(data, line.itemId),
        quantity: -line.quantity,
        what: 'damaged',
        number: adjustment.number,
        reason: adjustment.reason,
      });
    }
  }
  for (const back of inventory.saleReturns) {
    if (back.status !== 'approved') continue;
    for (const line of back.lines) {
      if (line.condition !== 'damaged') continue;
      losses.push({
        id: `${back.id}_${line.saleLineId}`,
        on: back.decidedAt!.slice(0, 10),
        item: itemRef(data, line.itemId),
        quantity: line.quantity,
        what: 'damaged',
        number: back.number,
        reason: back.reason,
      });
    }
  }
  const valueMinor = sumOf(stock.lots, (lot) => lot.valueMinor);
  const ledgerMinor = ledgerSays(data, accounts.inventory, 'debit');
  return {
    categories: inventory.categories
      .map((item) =>
        row(
          item,
          stock.lots.filter((lot) => categoryOf(lot.itemId) === item.id),
        ),
      )
      .filter((item) => item.items > 0),
    places: inventory.locations.map((item) =>
      row(
        item,
        stock.lots.filter((lot) => lot.locationId === item.id),
      ),
    ),
    losses: losses.sort((a, b) => b.on.localeCompare(a.on) || b.number.localeCompare(a.number)),
    valueMinor,
    notValued: sumOf(inventory.items, (item) => levelOf(stock, item.id).notValued),
    ledgerMinor,
    agrees: valueMinor === ledgerMinor,
  };
}

/** Ordered, approved and paid in the period. What is owed is always as of now. */
export function spendingReportOf(data: Dataset, query: URLSearchParams): SpendingReport {
  const { inventory } = data;
  const { from, to } = period(query);
  const { invoices: payables, left } = payablesOf(data);
  const invoices = inventory.invoices.filter(
    (row) => row.decision === 'approved' && inside(row.decidedAt, from, to),
  );
  const orders = inventory.orders.filter(
    (row) =>
      (row.status === 'approved' || row.status === 'sent') && inside(row.createdAt, from, to),
  );
  const approvedOf = (id: string) => payables.find((row) => row.id === id)!.approvedMinor;
  const suppliers = inventory.suppliers
    .map(({ id, name }) => ({
      of: { id, name },
      orderedMinor: sumOf(
        orders.filter((row) => row.supplierId === id),
        orderTotal,
      ),
      approvedMinor: sumOf(
        invoices.filter((row) => row.supplierId === id),
        (row) => approvedOf(row.id),
      ),
      paidMinor: sumOf(
        inventory.payments.filter((row) => row.supplierId === id && inside(row.at, from, to)),
        (row) => row.amountMinor,
      ),
      dueMinor:
        sumOf(
          payables.filter((row) => row.supplierId === id),
          (row) => row.dueMinor,
        ) - (left.get(id) ?? 0),
    }))
    .filter((row) => row.orderedMinor || row.approvedMinor || row.paidMinor || row.dueMinor);
  const dueMinor = sumOf(suppliers, (row) => row.dueMinor);
  const ledgerMinor = ledgerSays(data, accounts.suppliersPayable, 'credit');
  return {
    from,
    to,
    suppliers,
    categories: inventory.categories
      .map(({ id, name }) => ({
        of: { id, name },
        approvedMinor: sumOf(
          invoices.flatMap((row) => row.lines),
          (line) =>
            inventory.items.find((item) => item.id === line.itemId)!.categoryId === id
              ? line.approvedQuantity! * line.approvedUnitMinor!
              : 0,
        ),
      }))
      .filter((row) => row.approvedMinor > 0),
    orderedMinor: sumOf(suppliers, (row) => row.orderedMinor),
    approvedMinor: sumOf(suppliers, (row) => row.approvedMinor),
    paidMinor: sumOf(suppliers, (row) => row.paidMinor),
    dueMinor,
    ledgerMinor,
    agrees: dueMinor === ledgerMinor,
  };
}

const costOf = (row: SaleRow) =>
  sumOf(row.lines, (line) => sumOf(line.taken, (part) => part.valueMinor));

/** A sale counts on the day it was paid, and a return on the day it was approved. */
export function storeReportOf(data: Dataset, query: URLSearchParams): StoreReport {
  const { inventory } = data;
  const { from, to } = period(query);
  const sales = inventory.sales.filter(
    (row) => row.status === 'completed' && inside(row.completedAt, from, to),
  );
  const returns = inventory.saleReturns.filter(
    (row) => row.status === 'approved' && inside(row.decidedAt, from, to),
  );
  const refundOf = (row: (typeof returns)[number]) => sumOf(row.lines, (line) => line.amountMinor);
  const costBack = (row: (typeof returns)[number]) =>
    sumOf(row.lines, (line) => (line.condition === 'good' ? line.costMinor : 0));
  const days = [
    ...new Set([
      ...sales.map((row) => row.completedAt!.slice(0, 10)),
      ...returns.map((row) => row.decidedAt!.slice(0, 10)),
    ]),
  ]
    .sort()
    .map((on) => {
      const sold = sales.filter((row) => row.completedAt!.startsWith(on));
      const back = returns.filter((row) => row.decidedAt!.startsWith(on));
      const revenueMinor = sumOf(sold, saleTotal) - sumOf(back, refundOf);
      const costMinor = sumOf(sold, costOf) - sumOf(back, costBack);
      const profitMinor = revenueMinor - costMinor;
      return { on, count: sold.length, revenueMinor, costMinor, profitMinor };
    });
  const lines = sales.flatMap((row) => row.lines);
  const backLines = returns.flatMap((row) => row.lines);
  const revenueMinor = sumOf(days, (row) => row.revenueMinor);
  const costMinor = sumOf(days, (row) => row.costMinor);
  const ledgerRevenueMinor = ledgerSays(data, accounts.storeSales, 'credit', { from, to });
  const ledgerCostMinor = ledgerSays(data, accounts.goodsSold, 'debit', { from, to });
  return {
    from,
    to,
    count: sales.length,
    grossMinor: sumOf(lines, (line) => line.quantity * line.unitPriceMinor),
    discountMinor: sumOf(lines, (line) => line.discountMinor),
    refundMinor: sumOf(returns, refundOf),
    revenueMinor,
    costMinor,
    profitMinor: revenueMinor - costMinor,
    ledgerRevenueMinor,
    ledgerCostMinor,
    agrees: revenueMinor === ledgerRevenueMinor && costMinor === ledgerCostMinor,
    days,
    cashiers: [...new Set(sales.map((row) => row.cashierId))].map((id) => {
      const own = sales.filter((row) => row.cashierId === id);
      return { name: actorName(data, id), count: own.length, totalMinor: sumOf(own, saleTotal) };
    }),
    methods: (['cash', 'bkash', 'nagad', 'bank'] as const)
      .map((method) => ({
        method,
        totalMinor: addUp(sales.filter((row) => row.method === method).map(saleTotal)),
      }))
      .filter((row) => row.totalMinor > 0),
    items: [...new Set(lines.map((line) => line.itemId))]
      .map((id) => {
        const own = lines.filter((line) => line.itemId === id);
        const back = backLines.filter((line) => line.itemId === id);
        return {
          item: itemRef(data, id),
          quantity: sumOf(own, (line) => line.quantity) - sumOf(back, (line) => line.quantity),
          revenueMinor:
            sumOf(own, (line) => line.quantity * line.unitPriceMinor - line.discountMinor) -
            sumOf(back, (line) => line.amountMinor),
        };
      })
      .sort((a, b) => b.revenueMinor - a.revenueMinor),
  };
}
