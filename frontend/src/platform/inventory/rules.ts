import type {
  MatchProblem,
  PurchaseOrderStatus,
  SaleStatus,
  SupplierInvoiceStatus,
} from '@/api/types';
import { percentOf, sumOf } from '../finance/money';

/** A cashier gives this much discount alone. More needs the right to authorise it. */
export const discountLimitPercent = 10;

export const withinDiscount = (discountMinor: number, grossMinor: number) =>
  discountMinor <= percentOf(grossMinor, discountLimitPercent);

export interface OrderCounts {
  ordered: number;
  cancelled: number;
  accepted: number;
}

/** What may still come. Rejected and damaged goods do not count, so they can be replaced. */
export const outstandingOf = ({ ordered, cancelled, accepted }: OrderCounts) =>
  ordered - cancelled - accepted;

/** The state of an order that was approved follows from its quantities and is never saved. */
export function orderStatus(
  saved: 'draft' | 'submitted' | 'approved' | 'rejected' | 'sent',
  lines: readonly OrderCounts[],
): PurchaseOrderStatus {
  if (saved === 'rejected') return saved;
  if (lines.every((line) => line.cancelled === line.ordered)) return 'cancelled';
  if (saved !== 'approved' && saved !== 'sent') return saved;
  if (lines.every((line) => outstandingOf(line) === 0)) return 'completed';
  return lines.some((line) => line.accepted > 0) ? 'partially_received' : saved;
}

export interface Claim {
  quantity: number;
  unitPriceMinor: number;
  /** Accepted, not sent back, and not recognised on another invoice. */
  toInvoice: number;
  orderPriceMinor: number;
}

/** Order, accepted goods and invoice next to each other. What differs is named, never hidden. */
export function problemsOf(claim: Claim): MatchProblem[] {
  const problems: MatchProblem[] = [];
  if (claim.quantity > claim.toInvoice) problems.push('quantity');
  if (claim.unitPriceMinor !== claim.orderPriceMinor) problems.push('price');
  return problems;
}

export function supplierInvoiceStatus(
  decision: 'waiting' | 'approved' | 'rejected',
  { paidMinor, dueMinor }: { paidMinor: number; dueMinor: number },
): SupplierInvoiceStatus {
  if (decision !== 'approved') return decision;
  if (dueMinor <= 0) return 'paid';
  return paidMinor > 0 ? 'partially_paid' : 'unpaid';
}

export function saleStatus(
  saved: 'pending' | 'completed' | 'failed' | 'cancelled',
  lines: readonly { quantity: number; returned: number }[],
  voided: boolean,
): SaleStatus {
  if (saved !== 'completed') return saved;
  if (voided) return 'voided';
  const back = sumOf(lines, (line) => line.returned);
  if (back === 0) return 'completed';
  return back === sumOf(lines, (line) => line.quantity) ? 'returned' : 'partly_returned';
}

export interface Owed {
  id: string;
  supplierId: string;
  /** Approved, corrected and less what was paid. */
  openMinor: number;
}

/**
 * Sets the credit of returned goods off against what is owed to the same supplier: first the
 * invoice the goods came with, then the others in the order they were approved. What is left
 * over is money the supplier owes the school.
 */
export function setOff(
  invoices: readonly Owed[],
  credits: readonly { supplierId: string; invoiceId: string | null; amountMinor: number }[],
) {
  const credited = new Map(invoices.map((row) => [row.id, 0]));
  const left = new Map<string, number>();
  const give = (row: Owed, amount: number) => {
    const part = Math.min(amount, Math.max(0, row.openMinor - credited.get(row.id)!));
    credited.set(row.id, credited.get(row.id)! + part);
    return amount - part;
  };
  const rest = credits.map((credit) => {
    const own = invoices.find((row) => row.id === credit.invoiceId);
    return { ...credit, amountMinor: own ? give(own, credit.amountMinor) : credit.amountMinor };
  });
  for (const { supplierId, amountMinor } of rest) {
    let amount = amountMinor;
    for (const row of invoices) {
      if (amount === 0) break;
      if (row.supplierId === supplierId) amount = give(row, amount);
    }
    left.set(supplierId, (left.get(supplierId) ?? 0) + amount);
  }
  return { credited, left };
}
