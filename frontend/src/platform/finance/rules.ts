import type { InvoiceStatus } from '@/api/types';
import { sumOf } from './money';

export interface Payable {
  id: string;
  number: string;
  dueOn: string;
  /** What may still be paid: due, and not already on its way with a provider. */
  freeMinor: number;
}

const oldestFirst = (a: Payable, b: Payable) =>
  a.dueOn.localeCompare(b.dueOn) || a.number.localeCompare(b.number);

/**
 * Spreads a payment over invoices: the oldest due date first, then the invoice number. The desk
 * shows it with this function before anything is sent, and the API decides with the same one.
 * Null when the amount is not a positive whole number or is more than the invoices ask for.
 */
export function allocate(amountMinor: number, invoices: readonly Payable[]) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return null;
  if (amountMinor > sumOf(invoices, (row) => row.freeMinor)) return null;
  let left = amountMinor;
  return [...invoices]
    .sort(oldestFirst)
    .map(({ id, freeMinor }) => {
      const part = Math.min(left, freeMinor);
      left -= part;
      return { invoiceId: id, amountMinor: part };
    })
    .filter((row) => row.amountMinor > 0);
}

/** Fills places in their order, each up to what it holds. */
export function fill(amountMinor: number, places: readonly number[]) {
  let left = amountMinor;
  return places.map((most) => {
    const part = Math.min(left, most);
    left -= part;
    return part;
  });
}

export function invoiceStatus(
  invoice: { cancelled: boolean; dueOn: string; paidMinor: number; dueMinor: number },
  today: string,
): InvoiceStatus {
  if (invoice.cancelled) return 'cancelled';
  if (invoice.dueMinor === 0) return 'paid';
  if (invoice.dueOn < today) return 'overdue';
  return invoice.paidMinor > 0 ? 'partially_paid' : 'unpaid';
}

/** Debits equal credits, every line is one of the two, and something is posted at all. */
export function isBalanced(lines: readonly { debitMinor: number; creditMinor: number }[]) {
  const debit = sumOf(lines, (line) => line.debitMinor);
  return (
    lines.length >= 2 &&
    lines.every(
      ({ debitMinor, creditMinor }) =>
        Number.isSafeInteger(debitMinor) &&
        Number.isSafeInteger(creditMinor) &&
        debitMinor >= 0 &&
        creditMinor >= 0 &&
        (debitMinor === 0) !== (creditMinor === 0),
    ) &&
    debit === sumOf(lines, (line) => line.creditMinor)
  );
}
