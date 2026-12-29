import type {
  StockAdjustmentInput,
  StockCountInput,
  StockIssueInput,
  StockItemInput,
  StockItemUpdate,
  StockListInput,
  StockListUpdate,
  StockLocationInput,
  StockLocationUpdate,
  StockSetup,
  StockTransferInput,
} from '@/api/types';
import { clock } from '../clock';
import { audit, changesBetween } from '../data/audit';
import type {
  StockAdjustmentRow,
  StockCountRow,
  StockIssueRow,
  StockItemRow,
  StockListRow,
  StockLocationRow,
  StockTransferRow,
} from '../data/inventory-types';
import {
  adjustmentView,
  approvalsFor,
  assetViews,
  countView,
  issueView,
  itemDetailView,
  itemView,
  movementViews,
  transferView,
} from '../data/inventory-views';
import { nextDocument } from '../data/ledger';
import { plain } from '../data/names';
import { onOrderOf } from '../data/procurement';
import { levelOf, stockOf } from '../data/stock';
import { carryOutAdjustment, isRefusal, issueStock, transferStock } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, paginate, queryOf } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict, refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import {
  anyOf,
  asked,
  both,
  decision,
  departments,
  lineProblem,
  lines,
  matches,
  openLocation,
  price,
  reason,
  settle,
  someUnits,
  tell,
  units,
  watchingStock,
} from './inventory-commands';
import { overviewOf, stockReportOf } from './inventory-reports';

const statuses = ['active', 'archived'] as const;
const kinds = ['supply', 'resale', 'asset'] as const;
const requestStates = ['requested', 'approved', 'rejected'] as const;

/* ------------------------------------------------------- Lists and catalogue */

const setupOf = (data: Dataset): StockSetup => ({
  categories: data.inventory.categories,
  units: data.inventory.units,
  locations: data.inventory.locations,
});
const trimmed = ({ en, bn }: { en: string; bn: string }) => ({ en: en.trim(), bn: bn.trim() });
const known = (rows: readonly StockListRow[], name: { en: string; bn: string }, own?: string) =>
  rows.some((row) => row.id !== own && row.name.en.toLowerCase() === name.en.trim().toLowerCase());

/** Categories, units and places are the same small list with a name in both languages. */
const listHandlers = (list: 'categories' | 'units') => [
  creation<StockListInput, StockListRow>({
    path: `/inventory/${list}`,
    permission: 'inventory.manage',
    shape: { name: shape.bothNames },
    find: (data, _, id) => data.inventory[list].find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (known(data.inventory[list], body.name)) return fieldsProblem({ name: 'duplicate' });
      const row = { id: nextId(data, 'stl'), version: 1, name: trimmed(body.name) };
      data.inventory[list].push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_setup',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ data }) => setupOf(data),
  }),
  change<StockListUpdate, StockListRow>({
    method: 'put',
    path: `/inventory/${list}/:entryId`,
    permission: 'inventory.manage',
    shape: { name: shape.bothNames, version: shape.version },
    find: (data, _, { entryId }) => data.inventory[list].find((row) => row.id === entryId),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      if (known(data.inventory[list], body.name, row.id)) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const after = { name: trimmed(body.name) };
      audit(data, context.session, {
        action: 'updated',
        resource: 'stock_setup',
        resourceId: row.id,
        resourceName: after.name,
        changes: changesBetween(data, row, after),
      });
      Object.assign(row, after, { version: row.version + 1 });
    },
    view: ({ data }) => setupOf(data),
  }),
];

const itemShape = {
  sku: shape.words(20, { required: true }),
  barcode: shape.nullable(shape.words(32, { required: true })),
  name: shape.bothNames,
  categoryId: shape.id,
  unitId: shape.id,
  kind: shape.oneOf(kinds),
  priceMinor: shape.nullable(price),
  reorderLevel: someUnits,
  reorderQuantity: someUnits,
};

function itemProblem(data: Dataset, body: StockItemInput, own?: string) {
  const { items, categories, units: names } = data.inventory;
  const fields: Fields = {};
  const others = items.filter((row) => row.id !== own);
  const sku = body.sku.trim().toUpperCase();
  const barcode = body.barcode?.trim();
  if (!/^[A-Z0-9.-]+$/.test(sku)) fields.sku = 'code_format';
  else if (others.some((row) => row.sku === sku)) fields.sku = 'duplicate';
  if (barcode && !/^[A-Za-z0-9-]+$/.test(barcode)) fields.barcode = 'code_format';
  // A scanner reads either code, so one never stands for two items.
  else if (barcode && others.some((row) => row.barcode === barcode || row.sku === barcode)) {
    fields.barcode = 'duplicate';
  }
  if (!categories.some((row) => row.id === body.categoryId)) fields.categoryId = 'unknown';
  if (!names.some((row) => row.id === body.unitId)) fields.unitId = 'unknown';
  if (body.kind === 'resale' && body.priceMinor === null) fields.priceMinor = 'required';
  if (body.kind !== 'resale' && body.priceMinor !== null) fields.priceMinor = 'not_for_sale';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const itemOf = (body: StockItemInput) => ({
  sku: body.sku.trim().toUpperCase(),
  barcode: body.barcode?.trim() ?? null,
  name: trimmed(body.name),
  categoryId: body.categoryId,
  unitId: body.unitId,
  kind: body.kind,
  priceMinor: body.priceMinor,
  reorderLevel: body.reorderLevel,
  reorderQuantity: body.reorderQuantity,
});

const stockLines = lines({ itemId: shape.id, quantity: units });

export const inventoryStockHandlers = [
  reading('/inventory/overview', 'inventory.view', (context) =>
    overviewOf(context.read(), context.session),
  ),

  reading('/inventory/approvals', null, (context) => {
    const denied = anyOf(
      'procurement.approve',
      'inventory.approve',
      'finance.approve',
      'store.authorize',
    )(context);
    if (denied) return denied;
    return { items: context.empty ? [] : approvalsFor(context.read(), context.session) };
  }),

  reading('/inventory/setup', null, (context) => {
    const denied = anyOf('inventory.view', 'procurement.view')(context);
    return denied ?? setupOf(context.read());
  }),
  ...listHandlers('categories'),
  ...listHandlers('units'),

  creation<StockLocationInput, StockLocationRow>({
    path: '/inventory/locations',
    permission: 'inventory.manage',
    shape: { name: shape.bothNames, kind: shape.oneOf(['warehouse', 'shop']) },
    find: (data, _, id) => data.inventory.locations.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (known(data.inventory.locations, body.name)) return fieldsProblem({ name: 'duplicate' });
      const row: StockLocationRow = {
        id: nextId(data, 'loc'),
        version: 1,
        name: trimmed(body.name),
        kind: body.kind,
        status: 'active',
      };
      data.inventory.locations.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_setup',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ data }) => setupOf(data),
  }),

  change<StockLocationUpdate, StockLocationRow>({
    method: 'put',
    path: '/inventory/locations/:entryId',
    permission: 'inventory.manage',
    shape: {
      name: shape.bothNames,
      kind: shape.oneOf(['warehouse', 'shop']),
      status: shape.oneOf(statuses),
      version: shape.version,
    },
    find: (data, _, { entryId }) => data.inventory.locations.find((row) => row.id === entryId),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      if (known(data.inventory.locations, body.name, row.id)) {
        return fieldsProblem({ name: 'duplicate' });
      }
      const holds = stockOf(data).lots.some((lot) => lot.locationId === row.id);
      const expected = data.inventory.orders.some(
        (order) =>
          order.locationId === row.id && (order.status === 'approved' || order.status === 'sent'),
      );
      if (body.status === 'archived' && row.status === 'active' && (holds || expected)) {
        return conflict('status', 'in_use');
      }
      const after = { name: trimmed(body.name), kind: body.kind, status: body.status };
      audit(data, context.session, {
        action: 'updated',
        resource: 'stock_setup',
        resourceId: row.id,
        resourceName: after.name,
        changes: changesBetween(data, row, after),
      });
      Object.assign(row, after, { version: row.version + 1 });
    },
    view: ({ data }) => setupOf(data),
  }),

  reading('/inventory/items', null, (context, request) => {
    // Whoever writes a purchase request has to find the items too.
    const denied = anyOf('inventory.view', 'procurement.request', 'procurement.view')(context);
    if (denied) return denied;
    const wrong = filtersOf(
      request,
      { kind: kinds, status: statuses, level: ['low', 'none', 'not_valued'] },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const stock = stockOf(data);
    const at = query.get('locationId');
    const rows = (context.empty ? [] : data.inventory.items)
      .filter(
        (row) =>
          matches(query.get('q'), row.sku, row.barcode, ...both(row.name)) &&
          (!query.get('categoryId') || row.categoryId === query.get('categoryId')) &&
          (!query.get('kind') || row.kind === query.get('kind')) &&
          row.status === (query.get('status') ?? 'active') &&
          (!at || levelOf(stock, row.id, at).onHand > 0),
      )
      .map((row) => {
        const view = itemView(data, stock, row);
        return at ? { ...view, ...levelOf(stock, row.id, at) } : view;
      })
      .filter((row) => {
        const level = query.get('level');
        if (level === 'low') return row.low;
        if (level === 'none') return row.available === 0;
        return level !== 'not_valued' || row.notValued > 0;
      })
      .sort((a, b) => a.name.en.localeCompare(b.name.en));
    return {
      ...paginate(rows, request),
      totals: {
        valueMinor: rows.reduce((sum, row) => sum + row.valueMinor, 0),
        lowCount: rows.filter((row) => row.low).length,
      },
    };
  }),

  creation<StockItemInput, StockItemRow>({
    path: '/inventory/items',
    permission: 'inventory.manage',
    shape: itemShape,
    find: (data, _, id) => data.inventory.items.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = itemProblem(data, body);
      if (wrong) return wrong;
      const { id } = nextDocument(data, 'ITM', clock.now);
      const row: StockItemRow = { id, version: 1, ...itemOf(body), status: 'active' };
      data.inventory.items.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_item',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ data, row }) => itemView(data, stockOf(data), row),
  }),

  reading('/inventory/items/:itemId', 'inventory.view', (context, _, { itemId }) => {
    const data = context.read();
    const row = data.inventory.items.find((item) => item.id === itemId);
    return row ? itemDetailView(data, row) : missing();
  }),

  change<StockItemUpdate, StockItemRow>({
    method: 'put',
    path: '/inventory/items/:itemId',
    permission: 'inventory.manage',
    shape: { ...itemShape, version: shape.version, status: shape.oneOf(statuses) },
    find: (data, _, { itemId }) => data.inventory.items.find((row) => row.id === itemId),
    refusal: ({ data, body, row }) => itemProblem(data, body, row.id),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const used = data.inventory.movements.some((item) => item.itemId === row.id);
      // Ten boxes would silently become ten pieces.
      if (used && body.unitId !== row.unitId) return conflict('unitId', 'in_use');
      const { onHand } = levelOf(stockOf(data), row.id);
      if (body.status === 'archived' && row.status === 'active') {
        if (onHand > 0 || onOrderOf(data, row.id) > 0) return conflict('status', 'in_use');
      }
      const after = { ...itemOf(body), status: body.status };
      audit(data, context.session, {
        action: 'updated',
        resource: 'stock_item',
        resourceId: row.id,
        resourceName: after.name,
        changes: changesBetween(data, row, after),
      });
      Object.assign(row, after, { version: row.version + 1 });
    },
    view: ({ data, row }) => itemView(data, stockOf(data), row),
  }),

  reading('/inventory/movements', 'inventory.view', (context, request) => {
    const wrong = filtersOf(
      request,
      {
        kind: [
          'opening',
          'receipt',
          'valuation',
          'issue',
          'moved_out',
          'moved_in',
          'adjustment',
          'sale',
          'sale_return',
          'purchase_return',
        ],
      },
      ['from', 'to'],
    );
    if (wrong) return wrong;
    const query = queryOf(request);
    const rows = (context.empty ? [] : movementViews(context.read()))
      .filter(
        (row) =>
          matches(
            query.get('q'),
            row.number,
            row.source.number,
            row.item.sku,
            ...both(row.item.name),
          ) &&
          (!query.get('itemId') || row.item.id === query.get('itemId')) &&
          (!query.get('locationId') || row.location.id === query.get('locationId')) &&
          (!query.get('kind') || row.kind === query.get('kind')) &&
          row.at.slice(0, 10) >= (query.get('from') ?? '') &&
          row.at.slice(0, 10) <= (query.get('to') ?? '9999'),
      )
      .reverse();
    return paginate(rows, request);
  }),

  /* ------------------------------------------------------------ Hand out, move */

  reading('/inventory/issues', 'inventory.view', (context, request) => {
    const wrong = filtersOf(request, { department: departments }, []);
    if (wrong) return wrong;
    const data = context.read();
    const wanted = queryOf(request).get('department');
    const rows = (context.empty ? [] : data.inventory.issues)
      .filter((row) => !wanted || row.department === wanted)
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => issueView(data, row)), pageInfo };
  }),

  creation<StockIssueInput, StockIssueRow>({
    path: '/inventory/issues',
    permission: 'inventory.manage',
    shape: {
      locationId: shape.id,
      department: shape.oneOf(departments),
      recipient: shape.words(120, { required: true }),
      purpose: reason,
      lines: stockLines,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.inventory.issues.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (!openLocation(data, body.locationId)) return fieldsProblem({ locationId: 'unknown' });
      const wrong = lineProblem(data, body.lines);
      if (wrong) return wrong;
      const ids = body.lines.map((line) => line.itemId);
      const row = watchingStock(data, ids, () => issueStock(data, body, doing(context, clock.now)));
      if (isRefusal(row)) return refused(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_issue',
        resourceId: row.id,
        resourceName: plain(row.number),
      });
      return row;
    },
    view: ({ data, row }) => issueView(data, row),
  }),

  reading('/inventory/transfers', 'inventory.view', (context, request) => {
    const wrong = filtersOf(request, {}, []);
    if (wrong) return wrong;
    const data = context.read();
    const rows = (context.empty ? [] : data.inventory.relocations).toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => transferView(data, row)), pageInfo };
  }),

  creation<StockTransferInput, StockTransferRow>({
    path: '/inventory/transfers',
    permission: 'inventory.manage',
    shape: {
      fromId: shape.id,
      toId: shape.id,
      note: shape.words(500),
      lines: stockLines,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.inventory.relocations.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (!openLocation(data, body.fromId)) return fieldsProblem({ fromId: 'unknown' });
      if (!openLocation(data, body.toId)) return fieldsProblem({ toId: 'unknown' });
      if (body.fromId === body.toId) return fieldsProblem({ toId: 'same_place' });
      const wrong = lineProblem(data, body.lines);
      if (wrong) return wrong;
      const row = transferStock(data, body, doing(context, clock.now));
      if (isRefusal(row)) return refused(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_move',
        resourceId: row.id,
        resourceName: plain(row.number),
      });
      return row;
    },
    view: ({ data, row }) => transferView(data, row),
  }),

  /* --------------------------------------------------------- Count and correct */

  reading('/inventory/counts', 'inventory.view', (context, request) => {
    const wrong = filtersOf(request, {}, []);
    if (wrong) return wrong;
    const data = context.read();
    const rows = (context.empty ? [] : data.inventory.counts).toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => countView(data, row)), pageInfo };
  }),

  creation<StockCountInput, StockCountRow>({
    path: '/inventory/counts',
    permission: 'inventory.manage',
    shape: {
      locationId: shape.id,
      note: shape.words(500),
      lines: lines({ itemId: shape.id, expected: someUnits, counted: someUnits }),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.inventory.counts.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (!openLocation(data, body.locationId)) return fieldsProblem({ locationId: 'unknown' });
      const wrong = lineProblem(data, body.lines, { archived: true });
      if (wrong) return wrong;
      const stock = stockOf(data);
      const moved: Fields = {};
      body.lines.forEach((line, index) => {
        if (levelOf(stock, line.itemId, body.locationId).onHand !== line.expected) {
          moved[`lines.${index}.counted`] = 'moved';
        }
      });
      if (Object.keys(moved).length > 0) return refused({ fields: moved });
      const by = doing(context, clock.now);
      const head = nextDocument(data, 'CNT', by.at);
      const differences = body.lines.filter((line) => line.counted !== line.expected);
      let adjustmentId: string | null = null;
      if (differences.length > 0) {
        const adjustment: StockAdjustmentRow = {
          ...nextDocument(data, 'STA', by.at),
          ...asked(by),
          kind: 'count',
          locationId: body.locationId,
          reason: `Count ${head.number}${body.note.trim() && `: ${body.note.trim()}`}`,
          lines: differences.map(({ itemId, expected, counted }) => ({
            itemId,
            quantity: counted - expected,
            unitCostMinor: null,
            valueMinor: null,
          })),
        };
        data.inventory.adjustments.push(adjustment);
        adjustmentId = adjustment.id;
        askForAdjustment(data, adjustment);
      }
      const row: StockCountRow = {
        ...head,
        ...by,
        locationId: body.locationId,
        note: body.note.trim(),
        lines: body.lines,
        adjustmentId,
      };
      data.inventory.counts.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'stock_count',
        resourceId: row.id,
        resourceName: plain(row.number),
      });
      return row;
    },
    view: ({ data, row }) => countView(data, row),
  }),

  reading('/inventory/adjustments', 'inventory.view', (context, request) => {
    const wrong = filtersOf(request, { status: requestStates }, []);
    if (wrong) return wrong;
    const data = context.read();
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : data.inventory.adjustments)
      .filter((row) => !status || row.status === status)
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => adjustmentView(data, row, context.session)), pageInfo };
  }),

  reading('/inventory/adjustments/:adjustmentId', null, (context, _, { adjustmentId }) => {
    const denied = anyOf('inventory.view', 'inventory.approve')(context);
    if (denied) return denied;
    const data = context.read();
    const row = data.inventory.adjustments.find((item) => item.id === adjustmentId);
    return row ? adjustmentView(data, row, context.session) : missing();
  }),

  creation<StockAdjustmentInput, StockAdjustmentRow>({
    path: '/inventory/adjustments',
    permission: 'inventory.manage',
    shape: {
      kind: shape.oneOf(['damage', 'correction']),
      locationId: shape.id,
      reason,
      lines: lines({
        itemId: shape.id,
        quantity: shape.whole(-100_000, 100_000),
        unitCostMinor: shape.nullable(price),
      }),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.inventory.adjustments.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (!openLocation(data, body.locationId)) return fieldsProblem({ locationId: 'unknown' });
      const wrong = lineProblem(data, body.lines);
      if (wrong) return wrong;
      const stock = stockOf(data);
      const fields: Fields = {};
      const short: Fields = {};
      body.lines.forEach((line, index) => {
        const at = `lines.${index}.quantity`;
        if (line.quantity === 0) fields[at] = 'number';
        else if (body.kind === 'damage' && line.quantity > 0) fields[at] = 'less_only';
        else if (-line.quantity > levelOf(stock, line.itemId, body.locationId).available) {
          short[at] = 'not_enough_stock';
        }
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (Object.keys(short).length > 0) return refused({ fields: short });
      const by = doing(context, clock.now);
      const row: StockAdjustmentRow = {
        ...nextDocument(data, 'STA', by.at),
        ...asked(by),
        kind: body.kind,
        locationId: body.locationId,
        reason: body.reason.trim(),
        lines: body.lines.map((line) => ({
          ...line,
          unitCostMinor: line.quantity > 0 ? line.unitCostMinor : null,
          valueMinor: null,
        })),
      };
      data.inventory.adjustments.push(row);
      askForAdjustment(data, row);
      audit(data, context.session, {
        action: 'submitted',
        resource: 'stock_adjustment',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: row.reason,
      });
      return row;
    },
    view: ({ context, data, row }) => adjustmentView(data, row, context.session),
  }),

  decision<StockAdjustmentRow>({
    path: '/inventory/adjustments/:adjustmentId/decision',
    param: 'adjustmentId',
    permission: 'inventory.approve',
    rows: (data) => data.inventory.adjustments,
    waiting: (row) => row.status === 'requested',
    askedBy: (row) => [row.requestedById],
    carryOut: (data, row, decided) => {
      if (decided.decision === 'approved') {
        const ids = row.lines.map((line) => line.itemId);
        const refusal = watchingStock(data, ids, () =>
          carryOutAdjustment(data, row, { at: decided.at, byId: decided.byId }),
        );
        if (refusal) return refusal;
      }
      settle(row, decided);
    },
    resource: 'stock_adjustment',
    target: 'stock_adjustments',
    view: (data, row, context) => adjustmentView(data, row, context.session),
  }),

  reading('/inventory/asset-references', 'inventory.view', (context, request) => {
    const wrong = filtersOf(request, {}, []);
    return wrong ?? paginate(context.empty ? [] : assetViews(context.read()), request);
  }),

  reading('/inventory/report', null, (context) => {
    const denied = anyOf('inventory.view', 'finance.view')(context);
    return denied ?? stockReportOf(context.read());
  }),
];

function askForAdjustment(data: Dataset, row: StockAdjustmentRow) {
  tell(
    data,
    {
      en: `Stock correction to approve: ${row.number}`,
      bn: `মজুত সমন্বয় অনুমোদনের অপেক্ষায়: ${row.number}`,
    },
    { permission: 'inventory.approve' },
    'inventory_approvals',
  );
}
