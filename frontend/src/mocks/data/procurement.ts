import type { ProcurementAction } from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import {
  orderStatus,
  outstandingOf,
  problemsOf,
  setOff,
  supplierInvoiceStatus,
} from '@/platform/inventory/rules';
import type { Doing } from './finance';
import type { HistoryRow, PurchaseOrderRow, SupplierInvoiceRow } from './inventory-types';
import type { Dataset } from './types';

/** Adds a line to the history of a document. Nothing removes one. */
export const note = (
  row: { history: HistoryRow[]; version: number },
  action: ProcurementAction,
  { at, byId }: Doing,
  words = '',
) => {
  row.history.push({ action, at, byId, note: words.trim() });
};

/* ------------------------------------------------------------------- Orders */

/** The order next to everything that came and was invoiced on it, line by line. */
export function orderLinesOf(data: Dataset, order: PurchaseOrderRow) {
  const { deliveries, purchaseReturns, invoices } = data.inventory;
  const came = deliveries.filter((row) => row.orderId === order.id).flatMap((row) => row.lines);
  const back = purchaseReturns
    .filter((row) => row.status === 'approved')
    .flatMap((row) => row.lines);
  const claimed = invoices
    .filter((row) => row.orderId === order.id && row.decision === 'approved')
    .flatMap((row) => row.lines);
  return order.lines.map((line) => {
    const own = came.filter((item) => item.orderLineId === line.id);
    const ids = new Set(own.map((item) => item.id));
    const returns = back.filter((item) => ids.has(item.deliveryLineId));
    const accepted = sumOf(own, (item) => item.accepted);
    const invoiced = sumOf(
      claimed.filter((item) => item.orderLineId === line.id),
      (item) => item.approvedQuantity ?? 0,
    );
    const counts = { ordered: line.quantity, cancelled: line.cancelled, accepted };
    return {
      ...counts,
      id: line.id,
      itemId: line.itemId,
      unitPriceMinor: line.unitPriceMinor,
      rejected: sumOf(own, (item) => item.rejected),
      damaged: sumOf(own, (item) => item.damaged),
      returned: sumOf(returns, (item) => item.quantity),
      outstanding: outstandingOf(counts),
      invoiced,
      // Sent back before it had a cost: nobody may ask money for it any more.
      toInvoice: accepted - sumOf(returns, (item) => item.unvalued) - invoiced,
    };
  });
}

export const toInvoiceOf = (data: Dataset, order: PurchaseOrderRow, orderLineId: string) =>
  orderLinesOf(data, order).find((line) => line.id === orderLineId)!.toInvoice;

export const statusOfOrder = (data: Dataset, order: PurchaseOrderRow) =>
  orderStatus(order.status, orderLinesOf(data, order));

export const orderTotal = (order: PurchaseOrderRow) =>
  sumOf(order.lines, (line) => (line.quantity - line.cancelled) * line.unitPriceMinor);

/** Units of an item that are ordered and have not come. */
export const onOrderOf = (data: Dataset, itemId: string) =>
  sumOf(
    data.inventory.orders.filter((row) => row.status === 'approved' || row.status === 'sent'),
    (order) =>
      sumOf(
        orderLinesOf(data, order).filter((line) => line.itemId === itemId),
        (line) => line.outstanding,
      ),
  );

/* ----------------------------------------------------------------- Payables */

const approvedTotal = (row: SupplierInvoiceRow) =>
  sumOf(row.lines, (line) => (line.approvedQuantity ?? 0) * (line.approvedUnitMinor ?? 0));

/** Every approved invoice with what is still owed, after the credit of goods that went back. */
export function payablesOf(data: Dataset) {
  const { invoices, payments, payableAdjustments, purchaseReturns } = data.inventory;
  const approved = invoices
    .filter((row) => row.decision === 'approved')
    .sort((a, b) => a.decidedAt!.localeCompare(b.decidedAt!) || a.id.localeCompare(b.id))
    .map((row) => {
      const approvedMinor = approvedTotal(row);
      const adjustedMinor = sumOf(
        payableAdjustments.filter(
          (item) => item.invoiceId === row.id && item.status === 'approved',
        ),
        (item) => (item.direction === 'less' ? -item.amountMinor : item.amountMinor),
      );
      const paidMinor = sumOf(
        payments.filter((item) => item.invoiceId === row.id),
        (item) => item.amountMinor,
      );
      const openMinor = approvedMinor + adjustedMinor - paidMinor;
      const { id, supplierId } = row;
      return { id, supplierId, approvedMinor, adjustedMinor, paidMinor, openMinor };
    });
  const credits = purchaseReturns
    .filter((row) => row.status === 'approved')
    .sort((a, b) => a.decidedAt!.localeCompare(b.decidedAt!) || a.id.localeCompare(b.id))
    .flatMap((row) =>
      row.credits.map((credit) => ({
        ...credit,
        supplierId: invoices.find((item) => item.id === credit.invoiceId)!.supplierId,
      })),
    );
  const { credited, left } = setOff(approved, credits);
  return {
    invoices: approved.map((row) => ({
      ...row,
      creditedMinor: credited.get(row.id)!,
      dueMinor: row.openMinor - credited.get(row.id)!,
    })),
    /** Money a supplier owes the school, because the goods were paid before they went back. */
    left,
  };
}

const nothing = {
  approvedMinor: 0,
  adjustedMinor: 0,
  paidMinor: 0,
  creditedMinor: 0,
  dueMinor: 0,
};

export const payableOf = (data: Dataset, invoice: SupplierInvoiceRow) =>
  payablesOf(data).invoices.find((row) => row.id === invoice.id) ?? nothing;

export const statusOfInvoice = (data: Dataset, invoice: SupplierInvoiceRow) =>
  supplierInvoiceStatus(invoice.decision, payableOf(data, invoice));

/** Order, accepted goods and claim side by side. After the decision it shows how it was then. */
export function matchOf(data: Dataset, invoice: SupplierInvoiceRow) {
  const order = data.inventory.orders.find((row) => row.id === invoice.orderId)!;
  const lines = orderLinesOf(data, order);
  return invoice.lines.map((line) => {
    const own = lines.find((item) => item.id === line.orderLineId)!;
    // What this invoice took is not held against it.
    const toInvoice = own.toInvoice + (line.approvedQuantity ?? 0);
    const orderPriceMinor = own.unitPriceMinor;
    return {
      line,
      ordered: own.ordered,
      accepted: own.accepted,
      toInvoice,
      orderPriceMinor,
      problems: problemsOf({ ...line, toInvoice, orderPriceMinor }),
    };
  });
}
