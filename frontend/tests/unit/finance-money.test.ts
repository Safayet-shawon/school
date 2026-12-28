import { describe, expect, it } from 'vitest';
import { formatMinor, parseTaka, percentOf, plainTaka } from '@/platform/finance/money';
import { allocate, fill, invoiceStatus, isBalanced } from '@/platform/finance/rules';

describe('money', () => {
  it('reads taka digit by digit, in both scripts, and guesses nothing', () => {
    expect(parseTaka('1250')).toBe(125000);
    expect(parseTaka('1,25,000.5')).toBe(12500050);
    expect(parseTaka('১,২৫০.৭৫')).toBe(125075);
    // 0.1 + 0.2 and 1.005 are where decimal numbers go wrong.
    expect(parseTaka('0.10')! + parseTaka('0.20')!).toBe(parseTaka('0.30'));
    expect(parseTaka('19.99')).toBe(1999);
    for (const wrong of ['', '-5', '1.234', '1e3', '12a', '.5', '1..2', 'NaN', '99999999999999']) {
      expect(parseTaka(wrong), wrong).toBeNull();
    }
  });

  it('writes the amount back without losing a poisha', () => {
    for (const minor of [0, 1, 99, 100, 125075, 100_000_000_000]) {
      expect(parseTaka(plainTaka(minor))).toBe(minor);
    }
    expect(formatMinor(12500000, 'en')).toBe('৳1,25,000');
    expect(formatMinor(12500050, 'en')).toBe('৳1,25,000.50');
    expect(formatMinor(12500050, 'bn')).toBe('৳১,২৫,০০০.৫০');
    expect(formatMinor(-250, 'en')).toBe('−৳2.50');
    expect(formatMinor(100, 'en', { exact: true })).toBe('৳1.00');
  });

  it('takes a percentage as a whole number of poisha', () => {
    expect(percentOf(100, 50)).toBe(50);
    expect(percentOf(33, 50)).toBe(17);
    expect(percentOf(99999, 100)).toBe(99999);
    expect(Number.isInteger(percentOf(12345, 33))).toBe(true);
  });
});

describe('rules', () => {
  const invoices = [
    { id: 'c', number: 'INV-3', dueOn: '2026-10-10', freeMinor: 300 },
    { id: 'a', number: 'INV-1', dueOn: '2026-09-10', freeMinor: 100 },
    { id: 'b', number: 'INV-2', dueOn: '2026-10-10', freeMinor: 200 },
  ];

  it('spreads a payment over the oldest due date first, then the number', () => {
    expect(allocate(250, invoices)).toEqual([
      { invoiceId: 'a', amountMinor: 100 },
      { invoiceId: 'b', amountMinor: 150 },
    ]);
    expect(allocate(600, invoices)!.reduce((sum, row) => sum + row.amountMinor, 0)).toBe(600);
  });

  it('refuses every amount that is not possible', () => {
    for (const wrong of [0, -1, 601, 1.5, Number.NaN, Infinity]) {
      expect(allocate(wrong, invoices), String(wrong)).toBeNull();
    }
  });

  it('fills lines in their order', () => {
    expect(fill(250, [100, 100, 100])).toEqual([100, 100, 50]);
  });

  it('works the state of an invoice out', () => {
    const state = (more: object) =>
      invoiceStatus(
        { cancelled: false, dueOn: '2026-11-17', paidMinor: 0, dueMinor: 5, ...more },
        '2026-11-17',
      );
    expect(state({})).toBe('unpaid');
    expect(state({ paidMinor: 1 })).toBe('partially_paid');
    expect(state({ dueMinor: 0 })).toBe('paid');
    expect(state({ dueOn: '2026-11-16', paidMinor: 1 })).toBe('overdue');
    expect(state({ dueOn: '2026-11-16', dueMinor: 0 })).toBe('paid');
    expect(state({ cancelled: true })).toBe('cancelled');
  });

  it('knows a balanced entry', () => {
    const line = (debitMinor: number, creditMinor: number) => ({ debitMinor, creditMinor });
    expect(isBalanced([line(5, 0), line(0, 5)])).toBe(true);
    expect(isBalanced([line(5, 0), line(0, 4)])).toBe(false);
    expect(isBalanced([line(5, 5), line(0, 0)])).toBe(false);
    expect(isBalanced([line(-5, 0), line(0, -5)])).toBe(false);
    expect(isBalanced([])).toBe(false);
  });
});
