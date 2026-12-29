import { sumOf } from '../finance/money';

/**
 * First in, first out, in whole poisha. A lot keeps its total value, never a price for one unit,
 * because 100 poisha over 3 pencils has no exact price. Whoever takes a part takes its share,
 * rounded to the nearest poisha with a half rounded up, and the last unit takes whatever is left.
 * So the parts always add up to the lot, and nothing is lost or made by rounding.
 */
export interface Costed {
  quantity: number;
  valueMinor: number;
}

/** `total * part / whole`, half up. BigInt, because the product can pass 2^53. */
export function shareOf(total: number, part: number, whole: number) {
  if (part === whole) return total;
  const [t, p, w] = [BigInt(total), BigInt(part), BigInt(whole)];
  return Number((2n * t * p + w) / (2n * w));
}

export interface Taken<Lot> extends Costed {
  lot: Lot;
}

/** Takes a quantity from lots that are already in their order, or nothing when they hold less. */
export function takeInOrder<Lot extends Costed>(
  lots: readonly Lot[],
  quantity: number,
): Taken<Lot>[] | null {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
  if (sumOf(lots, (lot) => lot.quantity) < quantity) return null;
  const taken: Taken<Lot>[] = [];
  let left = quantity;
  for (const lot of lots) {
    if (left === 0) break;
    const part = Math.min(left, lot.quantity);
    if (part === 0) continue;
    taken.push({ lot, quantity: part, valueMinor: shareOf(lot.valueMinor, part, lot.quantity) });
    left -= part;
  }
  return taken;
}

/**
 * Spreads an amount over parts by their weight, so that the parts add up to it exactly. Used for
 * the discount of a sale: no line ever gets more discount than it costs.
 */
export function spread(amount: number, weights: readonly number[]) {
  const whole = weights.reduce((sum, item) => sum + item, 0);
  let before = 0;
  let given = 0;
  return weights.map((weight) => {
    before += weight;
    const upTo = whole === 0 ? 0 : Number((BigInt(amount) * BigInt(before)) / BigInt(whole));
    const part = upTo - given;
    given = upTo;
    return part;
  });
}

/**
 * What a part of a sold line is worth, after earlier parts of it came back. However often a line
 * is returned in pieces, the pieces add up to what was paid for it.
 */
export const partOf = (total: number, whole: number, before: number, part: number) =>
  shareOf(total, before + part, whole) - shareOf(total, before, whole);

/**
 * What the next returns of a sale cost, after `before` units of it came back. Counted from the
 * start of each lot, so it does not matter in how many parts the units come back.
 */
export function returnedCost<Lot extends Costed>(
  taken: readonly Lot[],
  before: number,
  quantity: number,
) {
  if (quantity <= 0 || sumOf(taken, (lot) => lot.quantity) < before + quantity) return null;
  const back: { from: Lot; quantity: number; valueMinor: number }[] = [];
  let skip = before;
  let left = quantity;
  for (const from of taken) {
    const gone = Math.min(skip, from.quantity);
    const part = Math.min(left, from.quantity - gone);
    skip -= gone;
    left -= part;
    if (part === 0) continue;
    const valueMinor = partOf(from.valueMinor, from.quantity, gone, part);
    back.push({ from, quantity: part, valueMinor });
  }
  return back;
}
