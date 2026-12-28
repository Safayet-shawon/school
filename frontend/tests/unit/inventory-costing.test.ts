// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { hand, move, newLot, stockOf } from '@/mocks/data/stock';
import { partOf, returnedCost, shareOf, spread, takeInOrder } from '@/platform/inventory/costing';
import {
  orderStatus,
  problemsOf,
  saleStatus,
  setOff,
  supplierInvoiceStatus,
  withinDiscount,
} from '@/platform/inventory/rules';
import { setUpMockApi } from './mock-api';
import { itemId, main, records, storeAgrees } from './phase-09';

const lots = [
  { id: 'a', quantity: 3, valueMinor: 100 },
  { id: 'b', quantity: 5, valueMinor: 999 },
];
const worth = (rows: readonly { valueMinor: number }[]) =>
  rows.reduce((sum, row) => sum + row.valueMinor, 0);

describe('first in, first out, in whole poisha', () => {
  it('takes the oldest first and gives the last unit whatever is left', () => {
    expect(takeInOrder(lots, 4)!.map((row) => [row.lot.id, row.quantity, row.valueMinor])).toEqual([
      ['a', 3, 100],
      ['b', 1, 200],
    ]);
    const one = [{ quantity: 3, valueMinor: 100 }];
    const parts: number[] = [];
    while (one[0]!.quantity > 0) {
      const [part] = takeInOrder(one, 1)!;
      parts.push(part!.valueMinor);
      one[0]!.quantity -= 1;
      one[0]!.valueMinor -= part!.valueMinor;
    }
    expect(parts).toEqual([33, 34, 33]);
    expect(one[0]!.valueMinor).toBe(0);
  });

  it('refuses more than there is, nothing, and half a unit', () => {
    for (const quantity of [9, 0, -1, 1.5, Number.NaN]) {
      expect(takeInOrder(lots, quantity)).toBeNull();
    }
  });

  it('stays exact where a product is larger than a number can hold', () => {
    expect(shareOf(900_000_000_000_001, 99_999, 100_000)).toBe(899_991_000_000_001);
  });

  it('spreads a discount without losing a poisha or giving more than a line costs', () => {
    for (const [amount, weights] of [
      [100, [333, 333, 334]],
      [1, [1, 1, 1]],
      [2, [1, 1, 1]],
      [999, [500, 0, 500]],
    ] as [number, number[]][]) {
      const parts = spread(amount, weights);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(amount);
      parts.forEach((part, index) => expect(part).toBeLessThanOrEqual(weights[index]!));
    }
  });

  it('gives back exactly what was taken, in however many parts', () => {
    const taken = takeInOrder(lots, 7)!;
    let cost = 0;
    let paid = 0;
    for (let before = 0; before < 7; before += 1) {
      cost += worth(returnedCost(taken, before, 1)!);
      paid += partOf(1_000, 7, before, 1);
    }
    expect(cost).toBe(worth(taken));
    expect(paid).toBe(1_000);
    expect(returnedCost(taken, 6, 2)).toBeNull();
  });
});

describe('states that follow from quantities and amounts', () => {
  it('of an order', () => {
    const line = (accepted: number, cancelled = 0) => ({ ordered: 10, accepted, cancelled });
    expect(orderStatus('sent', [line(0)])).toBe('sent');
    expect(orderStatus('sent', [line(4)])).toBe('partially_received');
    expect(orderStatus('sent', [line(4, 6)])).toBe('completed');
    expect(orderStatus('approved', [line(0, 10)])).toBe('cancelled');
    expect(orderStatus('draft', [line(0)])).toBe('draft');
    expect(orderStatus('rejected', [line(0)])).toBe('rejected');
  });

  it('of an invoice and its match', () => {
    const claim = { quantity: 5, unitPriceMinor: 100, toInvoice: 5, orderPriceMinor: 100 };
    expect(problemsOf(claim)).toEqual([]);
    expect(problemsOf({ ...claim, quantity: 6, unitPriceMinor: 99 })).toEqual([
      'quantity',
      'price',
    ]);
    expect(supplierInvoiceStatus('waiting', { paidMinor: 0, dueMinor: 0 })).toBe('waiting');
    expect(supplierInvoiceStatus('approved', { paidMinor: 1, dueMinor: 1 })).toBe('partially_paid');
    expect(supplierInvoiceStatus('approved', { paidMinor: 0, dueMinor: 0 })).toBe('paid');
  });

  it('of a sale', () => {
    const line = (returned: number) => ({ quantity: 2, returned });
    expect(saleStatus('pending', [line(0)], false)).toBe('pending');
    expect(saleStatus('completed', [line(1)], false)).toBe('partly_returned');
    expect(saleStatus('completed', [line(2)], false)).toBe('returned');
    expect(saleStatus('completed', [line(2)], true)).toBe('voided');
    expect([withinDiscount(100, 1_000), withinDiscount(101, 1_000)]).toEqual([true, false]);
  });

  it('of a credit that is larger than its own invoice', () => {
    const invoices = [
      { id: 'one', supplierId: 's', openMinor: 40 },
      { id: 'two', supplierId: 's', openMinor: 30 },
      { id: 'other', supplierId: 't', openMinor: 90 },
    ];
    const { credited, left } = setOff(invoices, [
      { supplierId: 's', invoiceId: 'two', amountMinor: 100 },
    ]);
    expect(Object.fromEntries(credited)).toEqual({ one: 40, two: 30, other: 0 });
    expect(left.get('s')).toBe(30);
  });
});

describe('the only two ways to change stock and ledger', () => {
  setUpMockApi();
  const by = { at: '2026-11-17T10:00:00+06:00', byId: 'usr_selina' };

  it('stop a movement that counts twice or takes more than a lot has', async () => {
    const data = structuredClone(records());
    const place = { itemId: itemId('OF-A4-80'), locationId: main() };
    const lot = newLot(data, { ...place, receivedAt: by.at, valued: true }, by.at);
    const source = { kind: 'adjustment', id: 'x', number: 'X' } as const;
    const change = (quantity: number, valueMinor: number, id = 'x') =>
      move(
        data,
        {
          kind: 'adjustment',
          ...place,
          lines: [{ lotId: lot.id, quantity, valueMinor }],
          source: { ...source, id },
        },
        by,
      );
    change(3, 300);
    expect(() => change(3, 300)).toThrow('Duplicate');
    expect(() => change(-4, -300, 'y')).toThrow('add up');
    expect(() => change(-3, -299, 'y')).toThrow('add up');
    expect(() => change(-1.5, -150, 'y')).toThrow('whole');
    const { locationId, ...elsewhere } = place;
    expect(locationId).toBe(main());
    expect(() =>
      move(
        data,
        {
          kind: 'adjustment',
          ...elsewhere,
          locationId: 'elsewhere',
          lines: [{ lotId: lot.id, quantity: 1, valueMinor: 1 }],
          source,
        },
        by,
      ),
    ).toThrow('not at this place');
    expect(stockOf(data).lots.find((row) => row.id === lot.id)).toMatchObject({
      quantity: 3,
      valueMinor: 300,
    });
    await storeAgrees();
  });

  it('answer the same event once and refuse another one under its name', () => {
    const data = structuredClone(records());
    const id = (code: string) => data.ledgerAccounts.find((row) => row.code === code)!.id;
    const words = { en: 'Test', bn: 'পরীক্ষা' };
    const lines = (amount: number) => [
      { accountId: id('5210'), debitMinor: amount, creditMinor: 0 },
      { accountId: id('1200'), debitMinor: 0, creditMinor: amount },
    ];
    const first = hand(data, 'stock_adjustment', 'event:loss', words, lines(500), by);
    const count = data.journals.length;
    expect(hand(data, 'stock_adjustment', 'event:loss', words, lines(500), by)).toEqual(first);
    expect(data.journals).toHaveLength(count);
    expect(() => hand(data, 'stock_adjustment', 'event:loss', words, lines(501), by)).toThrow(
      'other amounts',
    );
    expect(hand(data, 'stock_adjustment', 'event:found', words, lines(0), by)).toBeNull();
  });
});
