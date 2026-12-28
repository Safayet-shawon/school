import { describe, expect, it } from 'vitest';
import type { CatalogItem } from '@/api/types';
import {
  billOf,
  itemByCode,
  searchCatalog,
  withQuantity,
  type Terms,
} from '@/sections/inventory/cart';

const item = (id: string, priceMinor: number, available: number): CatalogItem => ({
  id,
  sku: `BK-${id}`,
  barcode: `890${id}`,
  name: { en: `Copy ${id}`, bn: `খাতা ${id}` },
  category: { en: 'Stationery', bn: 'স্টেশনারি' },
  unit: { en: 'Piece', bn: 'টি' },
  priceMinor,
  available,
});
const items = [item('1', 5_000, 10), item('2', 12_550, 2), item('10', 100, 0)];
const terms = (part: Partial<Terms> = {}): Terms => ({
  discount: '',
  reason: '',
  method: 'cash',
  received: '',
  ...part,
});

describe('finding goods at the counter', () => {
  it('reads a whole barcode or code, and nothing less', () => {
    expect(itemByCode(items, ' 8901 ')?.id).toBe('1');
    expect(itemByCode(items, 'bk-10')?.id).toBe('10');
    expect(itemByCode(items, '890')).toBeUndefined();
    expect(itemByCode(items, '  ')).toBeUndefined();
  });

  it('searches both languages, word by word', () => {
    expect(searchCatalog(items, 'খাতা 2').map(({ id }) => id)).toEqual(['2']);
    expect(searchCatalog(items, 'stationery copy')).toHaveLength(3);
    expect(searchCatalog(items, 'globe')).toEqual([]);
  });
});

describe('the cart', () => {
  it('never holds more than there is, or a line of nothing', () => {
    const one = withQuantity([], items[1]!, 1);
    expect(one).toEqual([{ itemId: '2', quantity: 1 }]);
    expect(withQuantity(one, items[1]!, 9)).toEqual([{ itemId: '2', quantity: 2 }]);
    expect(withQuantity(one, items[1]!, 0)).toEqual([]);
    expect(withQuantity(one, items[1]!, Number.NaN)).toEqual([]);
    expect(withQuantity([], items[2]!, 1)).toEqual([]);
  });
});

describe('the bill', () => {
  const cart = [
    { itemId: '1', quantity: 2 },
    { itemId: '2', quantity: 1 },
  ];

  it('adds up in whole poisha and gives the change', () => {
    const bill = billOf(cart, items, terms({ received: '500' }), false);
    expect(bill).toMatchObject({ grossMinor: 22_550, totalMinor: 22_550, changeMinor: 27_450 });
    expect(bill.problems).toEqual({});
  });

  it('asks for the cash, and for enough of it', () => {
    expect(billOf(cart, items, terms(), false).problems).toEqual({ received: 'required' });
    expect(billOf(cart, items, terms({ received: '225' }), false).problems).toEqual({
      received: 'not_enough_received',
    });
    expect(billOf(cart, items, terms({ method: 'bkash' }), false).problems).toEqual({});
  });

  it('keeps the discount inside what the cashier may give', () => {
    const with10 = terms({ method: 'bank', discount: '22.55', reason: 'Prize' });
    expect(billOf(cart, items, with10, false).problems).toEqual({});
    const more = { ...with10, discount: '22.56' };
    expect(billOf(cart, items, more, false).problems).toEqual({ discount: 'discount_limit' });
    expect(billOf(cart, items, more, true).problems).toEqual({});
    expect(billOf(cart, items, { ...more, discount: '225.50' }, true).problems).toEqual({
      discount: 'above_total',
    });
    expect(billOf(cart, items, { ...with10, reason: ' ' }, false).problems).toEqual({
      reason: 'required',
    });
    expect(billOf(cart, items, { ...with10, discount: 'ten' }, false).problems).toEqual({
      discount: 'amount',
    });
  });

  it('names what somebody else bought in the meantime', () => {
    const bill = billOf([{ itemId: '2', quantity: 3 }], items, terms(), false);
    expect(bill.short.map(({ item: { id } }) => id)).toEqual(['2']);
  });
});
