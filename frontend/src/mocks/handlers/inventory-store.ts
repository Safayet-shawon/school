import type {
  FinanceCommand,
  SaleInput,
  SalePaymentAnswer,
  SaleReturnInput,
  Session,
} from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { spread } from '@/platform/inventory/costing';
import { discountLimitPercent, withinDiscount } from '@/platform/inventory/rules';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import type { SaleReturnRow, SaleRow } from '../data/inventory-types';
import {
  itemRef,
  may,
  refundedOf,
  saleReturnView,
  saleView,
  statusOfSale,
  storeStudentView,
} from '../data/inventory-views';
import { accountOf, nextDocument } from '../data/ledger';
import { balanceHidden } from '../data/ledger-access';
import { plain } from '../data/names';
import { levelOf, stockOf } from '../data/stock';
import {
  completeSale,
  isRefusal,
  openSale,
  refundFor,
  returnedOf,
  saleMoney,
  saleTotal,
  takeBack,
  no,
} from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, queryOf, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict, refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import {
  amount,
  anyOf,
  asked,
  both,
  command,
  decision,
  lineProblem,
  lines,
  matches,
  openLocation,
  price,
  reason,
  settle,
  tell,
  units,
  watchingStock,
} from './inventory-commands';
import { storeReportOf } from './inventory-reports';

const methods = ['cash', 'bkash', 'nagad', 'bank'] as const;
const readsSales = anyOf('store.sell', 'store.authorize', 'store.report', 'finance.view');
const store = (data: Dataset) => data.inventory;

/** A cashier sees their own sales. The sales of others are for whoever answers for the counter. */
const seesAll = (session: Session) =>
  may(session, 'store.authorize') || may(session, 'store.report') || may(session, 'finance.view');
const visible = (session: Session, row: SaleRow) =>
  seesAll(session) || row.cashierId === session.user.id;
const findSale = (data: Dataset, { session }: Context, { saleId }: Record<string, string>) =>
  store(data).sales.find((row) => row.id === saleId && visible(session, row));
const saleOf = (data: Dataset, id: string) => store(data).sales.find((row) => row.id === id)!;

/** What the counter may sell: an active item with a price. */
const forSale = (data: Dataset) =>
  store(data).items.filter(
    (row) => row.status === 'active' && row.kind === 'resale' && row.priceMinor !== null,
  );
const shops = (data: Dataset) =>
  store(data).locations.filter((row) => row.kind === 'shop' && row.status === 'active');

const finished = (data: Dataset, { session }: Context, row: SaleRow) =>
  audit(data, session, {
    action: 'status_changed',
    resource: 'store_sale',
    resourceId: row.id,
    resourceName: plain(row.number),
    changes: [{ field: 'status', before: null, after: plain(row.status) }],
  });

export const inventoryStoreHandlers = [
  reading('/store/catalog', 'store.sell', (context, request) => {
    const data = context.read();
    const places = shops(data);
    const wanted = queryOf(request).get('locationId');
    const at = wanted ? places.find((row) => row.id === wanted) : places[0];
    if (wanted && !at) return missing();
    const stock = stockOf(data);
    return {
      locations: places.map(({ id, name }) => ({ id, name })),
      locationId: at?.id ?? null,
      items:
        at && !context.empty
          ? forSale(data)
              .map((row) => ({
                ...itemRef(data, row.id),
                barcode: row.barcode,
                category: store(data).categories.find((item) => item.id === row.categoryId)!.name,
                priceMinor: row.priceMinor!,
                available: levelOf(stock, row.id, at.id).available,
              }))
              .sort((a, b) => a.name.en.localeCompare(b.name.en))
          : [],
      discountLimitPercent,
      mayAuthorize: may(context.session, 'store.authorize'),
    };
  }),

  reading('/store/students', 'store.sell', (context, request) => {
    const q = queryOf(request).get('q')?.trim() ?? '';
    // Two letters at least, so the list of all students cannot be read from here.
    if (q.length < 2 || context.empty) return { items: [] };
    const data = context.read();
    const found = data.students
      .filter((row) => row.status === 'active')
      .map((row) => storeStudentView(data, row.id))
      .filter((row) => matches(q, row.institutionalId, ...both(row.name)))
      .sort((a, b) => {
        const exact = (id: string) => (id.toLowerCase() === q.toLowerCase() ? 0 : 1);
        return (
          exact(a.institutionalId) - exact(b.institutionalId) || a.name.en.localeCompare(b.name.en)
        );
      });
    return { items: found.slice(0, 8) };
  }),

  reading('/store/sales', null, (context, request) => {
    const denied = readsSales(context);
    if (denied) return denied;
    const wrong = filtersOf(
      request,
      {
        method: methods,
        status: [
          'pending',
          'completed',
          'failed',
          'cancelled',
          'partly_returned',
          'returned',
          'voided',
        ],
      },
      ['from', 'to'],
    );
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).sales)
      .filter((row) => visible(context.session, row))
      .filter((row) => {
        const student = row.studentId ? storeStudentView(data, row.studentId) : null;
        const words = student ? [student.institutionalId, ...both(student.name)] : [];
        const day = row.at.slice(0, 10);
        return (
          matches(query.get('q'), row.number, row.receiptNumber, row.customerName, ...words) &&
          (!query.get('method') || row.method === query.get('method')) &&
          (!query.get('studentId') || row.studentId === query.get('studentId')) &&
          (!query.get('status') || statusOfSale(data, row) === query.get('status')) &&
          day >= (query.get('from') ?? '') &&
          day <= (query.get('to') ?? '9999')
        );
      })
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
    const { items, pageInfo } = paginate(rows, request);
    const paid = rows.filter((row) => row.status === 'completed');
    return {
      items: items.map((row) => saleView(data, row, context.session)),
      pageInfo,
      totals: {
        count: paid.length,
        totalMinor: sumOf(paid, saleTotal),
        refundedMinor: sumOf(paid, (row) => refundedOf(data, row.id)),
      },
    };
  }),

  reading('/store/sales/:saleId', null, (context, _, params) => {
    const denied = readsSales(context);
    if (denied) return denied;
    const data = context.read();
    const row = findSale(data, context, params);
    return row ? saleView(data, row, context.session) : missing();
  }),

  creation<SaleInput, SaleRow>({
    path: '/store/sales',
    permission: 'store.sell',
    shape: {
      locationId: shape.id,
      studentId: shape.nullable(shape.id),
      customerName: shape.words(120),
      lines: lines({ itemId: shape.id, quantity: units, unitPriceMinor: price }),
      discountMinor: shape.whole(0, 100_000_000_000),
      discountReason: shape.words(300),
      method: shape.oneOf(methods),
      receivedMinor: shape.nullable(amount),
      submissionKey: shape.submissionKey,
    },
    find: (data, { session }, id) =>
      store(data).sales.find((row) => row.id === id && visible(session, row)),
    create: ({ context, data, body }) => {
      const wrong = saleProblem(data, context.session, body);
      if (wrong) return wrong;
      const gross = body.lines.map((line) => line.quantity * line.unitPriceMinor);
      const discounts = spread(body.discountMinor, gross);
      const by = doing(context, clock.now);
      const sold = body.lines.map((line, index) => ({
        ...line,
        discountMinor: discounts[index]!,
      }));
      const ids = body.lines.map((line) => line.itemId);
      const row = openSale(data, body, sold, by);
      if (isRefusal(row)) return refused(row);
      if (row.method === 'cash') {
        const refusal = watchingStock(data, ids, () => completeSale(data, row, by));
        if (refusal) return refused(refusal);
      }
      audit(data, context.session, {
        action: 'created',
        resource: 'store_sale',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: row.discountReason,
      });
      return row;
    },
    view: ({ context, data, row }) => saleView(data, row, context.session),
  }),

  change<SalePaymentAnswer, SaleRow>({
    path: '/store/sales/:saleId/payment',
    permission: 'store.sell',
    shape: { ...command, outcome: shape.oneOf(['paid', 'declined']) },
    find: findSale,
    refusal: ({ row }) => (row.status === 'pending' ? null : no('status', 'state')),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      // Whatever the answer is, the goods are not reserved any more.
      if (body.outcome === 'declined') row.status = 'failed';
      else {
        const ids = row.lines.map((line) => line.itemId);
        const refusal = watchingStock(data, ids, () =>
          completeSale(data, row, doing(context, clock.now)),
        );
        if (refusal) return refused(refusal);
      }
      row.version += 1;
      finished(data, context, row);
    },
    view: ({ context, data, row }) => saleView(data, row, context.session),
  }),

  change<FinanceCommand, SaleRow>({
    path: '/store/sales/:saleId/cancellation',
    permission: 'store.sell',
    shape: command,
    find: findSale,
    refusal: ({ row }) => (row.status === 'pending' ? null : no('status', 'state')),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      row.status = 'cancelled';
      row.version += 1;
      finished(data, context, row);
    },
    view: ({ context, data, row }) => saleView(data, row, context.session),
  }),

  /* ---------------------------------------------------------------- Returns */

  creation<SaleReturnInput, SaleReturnRow>({
    path: '/store/sales/:saleId/returns',
    permission: null,
    allowed: anyOf('store.sell', 'store.authorize'),
    shape: {
      kind: shape.oneOf(['return', 'void']),
      reason,
      lines: lines({
        saleLineId: shape.id,
        quantity: units,
        condition: shape.oneOf(['good', 'damaged']),
      }),
      submissionKey: shape.submissionKey,
    },
    find: (data, { session }, id) =>
      store(data).saleReturns.find(
        (row) => row.id === id && visible(session, saleOf(data, row.saleId)),
      ),
    create: ({ context, data, body, params }) => {
      const sale = findSale(data, context, params);
      if (!sale) return missing();
      if (sale.status !== 'completed') return conflict('status', 'not_paid');
      if (body.kind === 'void') {
        const before = store(data).saleReturns.some(
          (row) => row.saleId === sale.id && row.status !== 'rejected',
        );
        if (before) return conflict('kind', 'returned_before');
        if (sale.completedAt!.slice(0, 10) !== today()) return conflict('kind', 'not_today');
        if (body.lines.length > 0) return fieldsProblem({ lines: 'whole_sale' });
      } else if (body.lines.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
      const wanted =
        body.kind === 'void'
          ? sale.lines.map((line) => ({
              saleLineId: line.id,
              quantity: line.quantity,
              condition: 'good' as const,
            }))
          : body.lines;
      const fields: Fields = {};
      const over: Fields = {};
      wanted.forEach((line, index) => {
        const sold = sale.lines.find((item) => item.id === line.saleLineId);
        const first = wanted.findIndex((item) => item.saleLineId === line.saleLineId);
        if (!sold) fields[`lines.${index}.saleLineId`] = 'unknown';
        else if (first !== index) fields[`lines.${index}.saleLineId`] = 'twice';
        // What waits for a decision counts too, or two requests could ask for the same goods.
        else if (line.quantity > sold.quantity - returnedOf(data, sold.id, { waiting: true })) {
          over[`lines.${index}.quantity`] = 'above_sold';
        }
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (Object.keys(over).length > 0) return refused({ fields: over });
      const by = doing(context, clock.now);
      const row: SaleReturnRow = {
        ...nextDocument(data, body.kind === 'void' ? 'SVO' : 'SRT', by.at),
        ...asked(by),
        saleId: sale.id,
        kind: body.kind,
        reason: body.reason.trim(),
        lines: wanted.map((line) => {
          const sold = sale.lines.find((item) => item.id === line.saleLineId)!;
          const before = returnedOf(data, sold.id, { waiting: true });
          return {
            ...line,
            itemId: sold.itemId,
            amountMinor: refundFor(sold, before, line.quantity),
            costMinor: 0,
          };
        }),
      };
      store(data).saleReturns.push(row);
      audit(data, context.session, {
        action: 'submitted',
        resource: 'store_return',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: row.reason,
      });
      tell(
        data,
        {
          en: `Store return to approve: ${row.number}`,
          bn: `স্টোরের ফেরত অনুমোদনের অপেক্ষায়: ${row.number}`,
        },
        { permission: 'store.authorize' },
        'inventory_approvals',
      );
      return row;
    },
    view: ({ context, data, row }) => saleReturnView(data, row, context.session),
  }),

  reading('/store/returns', null, (context, request) => {
    const denied = readsSales(context);
    if (denied) return denied;
    const wrong = filtersOf(request, { status: ['requested', 'approved', 'rejected'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : store(data).saleReturns)
      .filter(
        (row) =>
          visible(context.session, saleOf(data, row.saleId)) && (!status || row.status === status),
      )
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => saleReturnView(data, row, context.session)), pageInfo };
  }),

  decision<SaleReturnRow>({
    path: '/store/returns/:returnId/decision',
    param: 'returnId',
    permission: 'store.authorize',
    rows: (data) => store(data).saleReturns,
    waiting: (row) => row.status === 'requested',
    askedBy: (row) => [row.requestedById],
    carryOut: (data, row, decided, session) => {
      if (decided.decision === 'approved') {
        const { id } = accountOf(data, saleMoney(saleOf(data, row.saleId)));
        if (balanceHidden(session, data, id)) return no('amountMinor', 'balance_hidden');
        const refusal = takeBack(data, row, { at: decided.at, byId: decided.byId });
        if (refusal) return refusal;
      }
      settle(row, decided);
      saleOf(data, row.saleId).version += 1;
    },
    resource: 'store_return',
    target: 'store_sales',
    view: (data, row, context) => saleReturnView(data, row, context.session),
  }),

  reading('/store/report', null, (context, request) => {
    const denied = anyOf('store.report', 'finance.view')(context);
    if (denied) return denied;
    return (
      filtersOf(request, {}, ['from', 'to']) ?? storeReportOf(context.read(), queryOf(request))
    );
  }),
];

/** Everything about a sale that can be wrong before the goods are counted. */
function saleProblem(data: Dataset, session: Session, body: SaleInput) {
  const place = openLocation(data, body.locationId);
  if (!place || place.kind !== 'shop') return fieldsProblem({ locationId: 'unknown' });
  if (
    body.studentId !== null &&
    !data.students.some((row) => row.id === body.studentId && row.status === 'active')
  ) {
    return fieldsProblem({ studentId: 'unknown' });
  }
  const wrong = lineProblem(data, body.lines);
  if (wrong) return wrong;
  const items = forSale(data);
  const fields: Fields = {};
  const changed: Fields = {};
  body.lines.forEach((line, index) => {
    const item = items.find((row) => row.id === line.itemId);
    if (!item) fields[`lines.${index}.itemId`] = 'not_for_sale';
    // The price is the school's. The screen only says which one the customer agreed to.
    else if (item.priceMinor !== line.unitPriceMinor) {
      changed[`lines.${index}.unitPriceMinor`] = 'price_changed';
    }
  });
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);
  if (Object.keys(changed).length > 0) return refused({ fields: changed });
  const gross = sumOf(body.lines, (line) => line.quantity * line.unitPriceMinor);
  if (body.discountMinor >= gross) return fieldsProblem({ discountMinor: 'above_total' });
  if (body.discountMinor > 0 && !body.discountReason.trim()) {
    return fieldsProblem({ discountReason: 'required' });
  }
  if (!withinDiscount(body.discountMinor, gross) && !may(session, 'store.authorize')) {
    return conflict('discountMinor', 'discount_limit');
  }
  const total = gross - body.discountMinor;
  if (body.method === 'cash') {
    if (body.receivedMinor === null) return fieldsProblem({ receivedMinor: 'required' });
    if (body.receivedMinor < total) return fieldsProblem({ receivedMinor: 'not_enough_received' });
  } else if (body.receivedMinor !== null) return fieldsProblem({ receivedMinor: 'cash_only' });
  return null;
}
