import type { CatalogItem, PaymentMethod } from '@/api/types';
import { parseTaka, sumOf } from '@/platform/finance/money';
import { withinDiscount } from '@/platform/inventory/rules';

/** What lies on the counter. Prices and stock are always read from the newest catalog. */
export interface CartLine {
  itemId: string;
  quantity: number;
}

const plain = (text: string) => text.trim().toLowerCase();

/** What a scanner or a person typed in full: the barcode or the code of the school. */
export const itemByCode = (items: readonly CatalogItem[], typed: string) => {
  const code = plain(typed);
  if (!code) return undefined;
  return items.find((item) => plain(item.barcode ?? '') === code || plain(item.sku) === code);
};

export function searchCatalog(items: readonly CatalogItem[], typed: string) {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const text = plain(
      [item.name.en, item.name.bn, item.sku, item.barcode ?? '', item.category.en].join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Never more than there is. Nothing at all takes the line away. */
export function withQuantity(
  cart: readonly CartLine[],
  item: Pick<CatalogItem, 'id' | 'available'>,
  wanted: number,
): CartLine[] {
  const quantity = Math.min(Math.max(0, Math.trunc(wanted) || 0), item.available);
  if (quantity === 0) return cart.filter((line) => line.itemId !== item.id);
  return cart.some((line) => line.itemId === item.id)
    ? cart.map((line) => (line.itemId === item.id ? { ...line, quantity } : line))
    : [...cart, { itemId: item.id, quantity }];
}

export const quantityOf = (cart: readonly CartLine[], itemId: string) =>
  cart.find((line) => line.itemId === itemId)?.quantity ?? 0;

export interface Terms {
  discount: string;
  reason: string;
  method: PaymentMethod;
  received: string;
}
export type TermProblem =
  'amount' | 'above_total' | 'required' | 'discount_limit' | 'not_enough_received';

/** The bill, and what still stands in the way of it. The API checks all of this again. */
export function billOf(
  cart: readonly CartLine[],
  items: readonly CatalogItem[],
  terms: Terms,
  mayAuthorize: boolean,
) {
  const lines = cart.flatMap((line) => {
    const item = items.find(({ id }) => id === line.itemId);
    return item ? [{ item, quantity: line.quantity }] : [];
  });
  const grossMinor = sumOf(lines, ({ item, quantity }) => item.priceMinor * quantity);
  const typed = terms.discount.trim() ? parseTaka(terms.discount) : 0;
  const discountMinor = typed ?? 0;
  const totalMinor = grossMinor - discountMinor;
  const problems: Partial<Record<'discount' | 'reason' | 'received', TermProblem>> = {};
  if (typed === null) problems.discount = 'amount';
  else if (discountMinor > 0 && discountMinor >= grossMinor) problems.discount = 'above_total';
  else if (!mayAuthorize && !withinDiscount(discountMinor, grossMinor)) {
    problems.discount = 'discount_limit';
  }
  if (discountMinor > 0 && !terms.reason.trim()) problems.reason = 'required';
  const receivedMinor =
    terms.method === 'cash' && terms.received.trim() ? parseTaka(terms.received) : null;
  if (terms.method === 'cash') {
    if (!terms.received.trim()) problems.received = 'required';
    else if (receivedMinor === null) problems.received = 'amount';
    else if (receivedMinor < totalMinor) problems.received = 'not_enough_received';
  }
  return {
    lines,
    grossMinor,
    discountMinor,
    totalMinor,
    receivedMinor,
    changeMinor: receivedMinor === null ? null : Math.max(0, receivedMinor - totalMinor),
    problems,
    /** Somebody else took the goods while this cart was open. */
    short: lines.filter(({ item, quantity }) => quantity > item.available),
  };
}
