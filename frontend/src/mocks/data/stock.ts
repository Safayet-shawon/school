import type { LedgerSource, LocalizedText, StockMovementKind, StockSourceKind } from '@/api/types';
import { boundaryAccounts, type LedgerPosting } from '@/platform/finance/ledger-boundary';
import { sumOf } from '@/platform/finance/money';
import { takeInOrder } from '@/platform/inventory/costing';
import type { Doing } from './finance';
import type { JournalRow, PostingLine } from './finance-types';
import type { StockLotRow, StockMovementRow } from './inventory-types';
import { accountOf, balancesOf, credit, debit, nextDocument, postFromOutside } from './ledger';
import type { Dataset } from './types';

/* ------------------------------------------------------------- What is there */

export interface LotState extends StockLotRow {
  quantity: number;
  valueMinor: number;
}

export interface Stock {
  lots: LotState[];
  /** Goods in a sale whose payment is on its way, by item and place. */
  reserved: Map<string, number>;
}

const place = (itemId: string, locationId: string) => `${itemId} ${locationId}`;

/** Adds the movements up. Nothing else says how much is in the store or what it is worth. */
export function stockOf(data: Dataset): Stock {
  const lots = new Map(
    data.inventory.lots.map((row): [string, LotState] => [
      row.id,
      { ...row, quantity: 0, valueMinor: 0 },
    ]),
  );
  for (const movement of data.inventory.movements) {
    for (const line of movement.lines) {
      const lot = lots.get(line.lotId)!;
      lot.quantity += line.quantity;
      lot.valueMinor += line.valueMinor;
    }
  }
  const reserved = new Map<string, number>();
  for (const sale of data.inventory.sales) {
    if (sale.status !== 'pending') continue;
    for (const line of sale.lines) {
      const at = place(line.itemId, sale.locationId);
      reserved.set(at, (reserved.get(at) ?? 0) + line.quantity);
    }
  }
  const inOrder = (a: LotState, b: LotState) =>
    a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id);
  return { lots: [...lots.values()].filter((lot) => lot.quantity > 0).sort(inOrder), reserved };
}

/** One item at one place, or in the whole school. */
export function levelOf(stock: Stock, itemId: string, locationId?: string) {
  const lots = stock.lots.filter(
    (lot) => lot.itemId === itemId && (!locationId || lot.locationId === locationId),
  );
  const onHand = sumOf(lots, (lot) => lot.quantity);
  const notValued = sumOf(lots, (lot) => (lot.valued ? 0 : lot.quantity));
  const reserved = locationId
    ? (stock.reserved.get(place(itemId, locationId)) ?? 0)
    : sumOf(
        [...stock.reserved].filter(([at]) => at.startsWith(`${itemId} `)),
        ([, quantity]) => quantity,
      );
  return {
    onHand,
    notValued,
    reserved,
    available: onHand - notValued - reserved,
    valueMinor: sumOf(lots, (lot) => lot.valueMinor),
  };
}

/** What one unit cost last time it was bought, for somebody who has to put a value on a find. */
export function lastCostOf(data: Dataset, itemId: string) {
  for (const movement of [...data.inventory.movements].reverse()) {
    if (movement.itemId !== itemId) continue;
    if (movement.kind !== 'valuation' && movement.kind !== 'opening') continue;
    const line = movement.lines.find((item) => item.quantity > 0);
    if (line) return Math.max(1, Math.round(line.valueMinor / line.quantity));
  }
  return null;
}

/* ----------------------------------------------------------------- Movements */

export interface MovementSource {
  kind: StockSourceKind;
  id: string;
  number: string;
}

interface Movement {
  kind: StockMovementKind;
  itemId: string;
  locationId: string;
  lines: StockMovementRow['lines'];
  source: MovementSource;
  note?: string;
}

/**
 * The only way stock changes. One document moves an item at a place once, so the same delivery or
 * sale can never count twice, and no lot can fall below zero. Either is a mistake of the program
 * and stops the whole request, which then saves nothing.
 */
export function move(data: Dataset, movement: Movement, doing: Doing) {
  const { movements } = data.inventory;
  const { kind, itemId, locationId, source } = movement;
  const twice = movements.some(
    (row) =>
      row.kind === kind &&
      row.source.kind === source.kind &&
      row.source.id === source.id &&
      row.itemId === itemId &&
      row.locationId === locationId,
  );
  if (twice) throw new Error(`Duplicate movement for ${source.number}`);
  for (const { lotId, quantity, valueMinor } of movement.lines) {
    const lot = data.inventory.lots.find((row) => row.id === lotId);
    if (!lot || lot.itemId !== itemId || lot.locationId !== locationId) {
      throw new Error(`Lot ${lotId} is not at this place`);
    }
    if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(valueMinor)) {
      throw new Error(`Not a whole number in ${source.number}`);
    }
    const before = movements.flatMap((row) => row.lines).filter((line) => line.lotId === lotId);
    const left = sumOf(before, (line) => line.quantity) + quantity;
    const worth = sumOf(before, (line) => line.valueMinor) + valueMinor;
    if (left < 0 || worth < 0 || (left === 0 && worth !== 0)) {
      throw new Error(`Lot ${lotId} would not add up`);
    }
  }
  const row: StockMovementRow = {
    ...nextDocument(data, 'MOV', doing.at),
    note: '',
    ...movement,
    ...doing,
  };
  movements.push(row);
  return row;
}

export function newLot(
  data: Dataset,
  lot: Pick<StockLotRow, 'itemId' | 'locationId' | 'receivedAt' | 'valued'> & Partial<StockLotRow>,
  at: string,
) {
  const row: StockLotRow = {
    deliveryLineId: null,
    invoiceId: null,
    ...lot,
    id: nextDocument(data, 'LOT', at).id,
  };
  data.inventory.lots.push(row);
  return row;
}

/**
 * The lots a quantity leaves from, the oldest first. Null when less is available. Goods without
 * an approved cost and goods reserved for a payment stay where they are.
 */
export function choose(data: Dataset, itemId: string, locationId: string, quantity: number) {
  const stock = stockOf(data);
  if (quantity > levelOf(stock, itemId, locationId).available) return null;
  return takeInOrder(
    stock.lots.filter(
      (lot) => lot.valued && lot.itemId === itemId && lot.locationId === locationId,
    ),
    quantity,
  );
}

export const outOf = (
  taken: readonly { lot: { id: string }; quantity: number; valueMinor: number }[],
) =>
  taken.map(({ lot, quantity, valueMinor }) => ({
    lotId: lot.id,
    quantity: -quantity,
    valueMinor: -valueMinor,
  }));

/* -------------------------------------------------------------------- Ledger */

const inventorySources: readonly LedgerSource[] = [
  'supplier_invoice',
  'supplier_payment',
  'supplier_adjustment',
  'purchase_return',
  'stock_opening',
  'stock_issue',
  'stock_adjustment',
  'store_sale',
  'store_return',
];

export const accounts = boundaryAccounts;
export const dr = (data: Dataset, code: string, amount: number) =>
  debit(accountOf(data, code).id, amount);
export const cr = (data: Dataset, code: string, amount: number) =>
  credit(accountOf(data, code).id, amount);

const print = (lines: readonly PostingLine[]) =>
  JSON.stringify(
    lines
      .filter((line) => line.debitMinor + line.creditMinor > 0)
      .map((line) => [line.accountId, line.debitMinor, line.creditMinor])
      .sort(),
  );

/**
 * Hands one finished event to the ledger through the door of Phase 08. The ledger answers a known
 * source ID with its first entry, whatever is in the second one. So the two are compared here:
 * the same event again changes nothing, and another event under the same ID stops the request.
 */
export function hand(
  data: Dataset,
  source: LedgerPosting['source'],
  sourceId: string,
  narration: LocalizedText,
  lines: PostingLine[],
  doing: Doing,
): JournalRow | null {
  if (lines.every((line) => line.debitMinor + line.creditMinor === 0)) return null;
  const journal = postFromOutside(
    data,
    { source, sourceId, on: doing.at.slice(0, 10), narration, lines },
    doing,
  );
  if (print(journal.lines) !== print(lines)) {
    throw new Error(`${sourceId} was posted before with other amounts`);
  }
  return journal;
}

/** The ledger entries a document led to, by their stage: `sale_1:revenue`, `sale_1:cost`. */
export const journalsOf = (data: Dataset, ...ids: string[]) =>
  data.journals
    .filter(
      (row) =>
        inventorySources.includes(row.source) &&
        ids.some((id) => row.sourceId === id || row.sourceId.startsWith(`${id}:`)),
    )
    .map(({ id, number }) => ({ id, number }));

/** What the ledger says about one account, on its own side. The reports compare with it. */
export function ledgerSays(
  data: Dataset,
  code: string,
  side: 'debit' | 'credit',
  period: { from?: string; to?: string } = {},
) {
  const { debitMinor = 0, creditMinor = 0 } =
    balancesOf(data, period).get(accountOf(data, code).id) ?? {};
  return side === 'debit' ? debitMinor - creditMinor : creditMinor - debitMinor;
}
