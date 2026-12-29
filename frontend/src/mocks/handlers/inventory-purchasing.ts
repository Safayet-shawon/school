import type {
  DeliveryInput,
  FinanceCommand,
  FinanceReasonCommand,
  OrderCancellation,
  PurchaseOrderInput,
  PurchaseReturnInput,
  QuotationInput,
  QuotationRequestInput,
  QuotationSelectionInput,
  RequisitionInput,
  RequisitionUpdate,
} from '@/api/types';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import type {
  DeliveryRow,
  PurchaseOrderRow,
  PurchaseReturnRow,
  QuotationRequestRow,
  RequisitionRow,
} from '../data/inventory-types';
import {
  buyersOf,
  deliveryView,
  orderFor,
  orderView,
  proposersOf,
  purchaseReturnView,
  quotationRequestFor,
  quotationRequestView,
  requisitionView,
  supplierRef,
} from '../data/inventory-views';
import { nextDocument } from '../data/ledger';
import { plain } from '../data/names';
import { note, orderLinesOf, statusOfOrder } from '../data/procurement';
import { receiveDelivery, sendBack, no } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, queryOf, stale, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict, refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import {
  anyOf,
  asked,
  both,
  command,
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

/** Whoever buys, decides or pays has to see the same papers. */
const readsPapers = anyOf('procurement.view', 'procurement.approve', 'finance.view');
const asks = 'procurement.request' as const;
const buys = 'procurement.manage' as const;

const store = (data: Dataset) => data.inventory;
const written = (
  data: Dataset,
  { session }: Context,
  action: 'created' | 'updated' | 'submitted' | 'status_changed',
  resource: 'requisition' | 'quotation_request' | 'purchase_order' | 'delivery' | 'purchase_return',
  row: { id: string; number: string },
  why?: string,
) =>
  audit(data, session, {
    action,
    resource,
    resourceId: row.id,
    resourceName: plain(row.number),
    ...(why ? { reason: why } : {}),
  });
const toApprove = (data: Dataset, number: string) =>
  tell(
    data,
    { en: `Waiting for your approval: ${number}`, bn: `আপনার অনুমোদনের অপেক্ষায়: ${number}` },
    { permission: 'procurement.approve' },
    'inventory_approvals',
  );

/* -------------------------------------------------------------- Requisitions */

const requisitionShape = {
  department: shape.oneOf(departments),
  costCentre: shape.words(20, { required: true }),
  purpose: reason,
  neededOn: shape.day,
  lines: lines({ itemId: shape.id, quantity: units, estimatedUnitMinor: price }),
  submissionKey: shape.submissionKey,
};
const requisitionProblem = (data: Dataset, body: RequisitionInput) =>
  body.neededOn < today() ? fieldsProblem({ neededOn: 'past' }) : lineProblem(data, body.lines);
const requisitionOf = ({
  department,
  costCentre,
  purpose,
  neededOn,
  lines: rows,
}: RequisitionInput) => ({
  department,
  costCentre: costCentre.trim(),
  purpose: purpose.trim(),
  neededOn,
  lines: rows,
});
const findRequisition = (data: Dataset, _: Context, { requisitionId }: Record<string, string>) =>
  store(data).requisitions.find((row) => row.id === requisitionId);
const notYours = (row: { requestedById?: string; createdById?: string }, context: Context) =>
  (row.requestedById ?? row.createdById) !== context.session.user.id
    ? no('status', 'not_yours')
    : null;

export const inventoryPurchasingHandlers = [
  reading('/procurement/requisitions', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const wrong = filtersOf(
      request,
      {
        status: ['draft', 'submitted', 'approved', 'rejected', 'cancelled'],
        department: departments,
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).requisitions)
      .filter(
        (row) =>
          matches(query.get('q'), row.number, row.purpose) &&
          (!query.get('status') || row.status === query.get('status')) &&
          (!query.get('department') || row.department === query.get('department')),
      )
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => requisitionView(data, row, context.session)), pageInfo };
  }),

  reading('/procurement/requisitions/:requisitionId', null, (context, _, params) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = findRequisition(data, context, params);
    return row ? requisitionView(data, row, context.session) : missing();
  }),

  creation<RequisitionInput, RequisitionRow>({
    path: '/procurement/requisitions',
    permission: asks,
    shape: requisitionShape,
    find: (data, _, id) => store(data).requisitions.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = requisitionProblem(data, body);
      if (wrong) return wrong;
      const by = doing(context, clock.now);
      const row: RequisitionRow = {
        ...nextDocument(data, 'REQ', by.at),
        version: 1,
        ...requisitionOf(body),
        status: 'draft',
        requestedById: by.byId,
        createdAt: by.at,
        history: [],
      };
      note(row, 'created', by);
      store(data).requisitions.push(row);
      written(data, context, 'created', 'requisition', row);
      return row;
    },
    view: ({ context, data, row }) => requisitionView(data, row, context.session),
  }),

  change<RequisitionUpdate, RequisitionRow>({
    method: 'put',
    path: '/procurement/requisitions/:requisitionId',
    permission: asks,
    shape: { ...requisitionShape, version: shape.version },
    find: findRequisition,
    refusal: ({ context, data, body, row }) =>
      notYours(row, context) ??
      (row.status === 'draft' ? requisitionProblem(data, body) : no('status', 'not_a_draft')),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      Object.assign(row, requisitionOf(body), { version: row.version + 1 });
      note(row, 'changed', doing(context, clock.now));
      written(data, context, 'updated', 'requisition', row);
    },
    view: ({ context, data, row }) => requisitionView(data, row, context.session),
  }),

  change<FinanceCommand, RequisitionRow>({
    path: '/procurement/requisitions/:requisitionId/submission',
    permission: asks,
    shape: command,
    find: findRequisition,
    refusal: ({ context, row }) =>
      notYours(row, context) ?? (row.status === 'draft' ? null : no('status', 'not_a_draft')),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      row.status = 'submitted';
      row.version += 1;
      note(row, 'submitted', doing(context, clock.now));
      written(data, context, 'submitted', 'requisition', row);
      toApprove(data, row.number);
    },
    view: ({ context, data, row }) => requisitionView(data, row, context.session),
  }),

  decision<RequisitionRow>({
    path: '/procurement/requisitions/:requisitionId/decision',
    param: 'requisitionId',
    permission: 'procurement.approve',
    rows: (data) => store(data).requisitions,
    waiting: (row) => row.status === 'submitted',
    askedBy: (row) => [row.requestedById],
    carryOut: (_, row, decided) => {
      row.status = decided.decision;
      note(row, decided.decision, decided, decided.note);
    },
    resource: 'requisition',
    target: 'requisitions',
    view: (data, row, context) => requisitionView(data, row, context.session),
  }),

  change<FinanceReasonCommand, RequisitionRow>({
    path: '/procurement/requisitions/:requisitionId/cancellation',
    permission: asks,
    shape: { ...command, reason },
    find: findRequisition,
    refusal: ({ context, data, row }) => {
      const denied = notYours(row, context);
      if (denied) return denied;
      if (!['draft', 'submitted', 'approved'].includes(row.status)) {
        return no('status', 'state');
      }
      return quotationRequestFor(data, row.id) ? no('status', 'in_use') : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      row.status = 'cancelled';
      row.version += 1;
      note(row, 'cancelled', doing(context, clock.now), body.reason);
      written(data, context, 'status_changed', 'requisition', row, body.reason);
    },
    view: ({ context, data, row }) => requisitionView(data, row, context.session),
  }),

  /* ------------------------------------------------------------- Quotations */

  reading('/procurement/quotation-requests', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const states = ['open', 'selection_submitted', 'approved', 'cancelled'];
    const wrong = filtersOf(request, { status: states }, []);
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).quotationRequests)
      .filter((row) => {
        const from = store(data).requisitions.find((item) => item.id === row.requisitionId)!;
        return (
          matches(query.get('q'), row.number, from.number, from.purpose) &&
          (!query.get('status') || row.status === query.get('status'))
        );
      })
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    const { session } = context;
    return { items: items.map((row) => quotationRequestView(data, row, session)), pageInfo };
  }),

  reading('/procurement/quotation-requests/:requestId', null, (context, _, params) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = findRequest(data, context, params);
    return row ? quotationRequestView(data, row, context.session) : missing();
  }),

  creation<QuotationRequestInput, QuotationRequestRow>({
    path: '/procurement/quotation-requests',
    permission: buys,
    shape: {
      requisitionId: shape.id,
      supplierIds: shape.list(shape.id, { most: 20, tooMany: 'too_many', unique: true }),
      closesOn: shape.day,
      note: shape.words(500),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => store(data).quotationRequests.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const from = store(data).requisitions.find((row) => row.id === body.requisitionId);
      if (!from) return fieldsProblem({ requisitionId: 'unknown' });
      if (from.status !== 'approved') return conflict('requisitionId', 'not_approved');
      if (quotationRequestFor(data, from.id)) return conflict('requisitionId', 'in_use');
      if (body.supplierIds.length === 0) return fieldsProblem({ supplierIds: 'nothing_chosen' });
      const active = (id: string) =>
        store(data).suppliers.some((row) => row.id === id && row.status === 'active');
      if (!body.supplierIds.every(active)) return fieldsProblem({ supplierIds: 'unknown' });
      if (body.closesOn < today()) return fieldsProblem({ closesOn: 'past' });
      const by = doing(context, clock.now);
      const row: QuotationRequestRow = {
        ...nextDocument(data, 'RFQ', by.at),
        version: 1,
        requisitionId: from.id,
        supplierIds: body.supplierIds,
        closesOn: body.closesOn,
        note: body.note.trim(),
        quotations: [],
        status: 'open',
        selection: null,
        createdById: by.byId,
        createdAt: by.at,
      };
      store(data).quotationRequests.push(row);
      written(data, context, 'created', 'quotation_request', row);
      return row;
    },
    view: ({ context, data, row }) => quotationRequestView(data, row, context.session),
  }),

  change<QuotationInput, QuotationRequestRow>({
    path: '/procurement/quotation-requests/:requestId/quotations',
    permission: buys,
    shape: {
      ...command,
      supplierId: shape.id,
      reference: shape.words(40, { required: true }),
      lines: lines({ itemId: shape.id, unitPriceMinor: price }),
      deliveryDays: shape.whole(0, 365),
      quality: shape.whole(1, 5),
      terms: shape.words(500),
      validUntil: shape.day,
    },
    find: findRequest,
    refusal: ({ data, body, row }) => {
      if (row.status !== 'open') return no('status', 'state');
      if (!row.supplierIds.includes(body.supplierId)) {
        return fieldsProblem({ supplierId: 'unknown' });
      }
      if (row.quotations.some((item) => item.supplierId === body.supplierId)) {
        return fieldsProblem({ supplierId: 'duplicate' });
      }
      const wrong = lineProblem(data, body.lines, { archived: true });
      if (wrong) return wrong;
      const wanted = store(data).requisitions.find((item) => item.id === row.requisitionId)!.lines;
      const complete =
        body.lines.length === wanted.length &&
        wanted.every((line) => body.lines.some((item) => item.itemId === line.itemId));
      // Half an offer cannot be compared with a whole one.
      if (!complete) return fieldsProblem({ lines: 'not_every_item' });
      return body.validUntil < today() ? fieldsProblem({ validUntil: 'past' }) : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const by = doing(context, clock.now);
      row.quotations.push({
        id: nextDocument(data, 'QUO', by.at).id,
        supplierId: body.supplierId,
        reference: body.reference.trim(),
        lines: body.lines,
        deliveryDays: body.deliveryDays,
        quality: body.quality,
        terms: body.terms.trim(),
        validUntil: body.validUntil,
        recordedById: by.byId,
        recordedAt: by.at,
      });
      row.version += 1;
      written(data, context, 'updated', 'quotation_request', row);
    },
    view: ({ context, data, row }) => quotationRequestView(data, row, context.session),
  }),

  change<QuotationSelectionInput, QuotationRequestRow>({
    path: '/procurement/quotation-requests/:requestId/selection',
    permission: buys,
    shape: {
      ...command,
      quotationId: shape.id,
      justification: shape.words(500, { required: true }),
    },
    find: findRequest,
    refusal: ({ body, row }) => {
      if (row.status !== 'open') return no('status', 'state');
      const chosen = row.quotations.find((item) => item.id === body.quotationId);
      if (!chosen) return fieldsProblem({ quotationId: 'unknown' });
      return chosen.validUntil < today() ? no('quotationId', 'expired') : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const { at, byId } = doing(context, clock.now);
      row.status = 'selection_submitted';
      row.selection = {
        quotationId: body.quotationId,
        justification: body.justification.trim(),
        byId,
        at,
        decidedById: null,
        decidedAt: null,
        decisionNote: '',
      };
      row.version += 1;
      written(data, context, 'submitted', 'quotation_request', row, body.justification);
      toApprove(data, row.number);
    },
    view: ({ context, data, row }) => quotationRequestView(data, row, context.session),
  }),

  decision<QuotationRequestRow>({
    path: '/procurement/quotation-requests/:requestId/decision',
    param: 'requestId',
    permission: 'procurement.approve',
    rows: (data) => store(data).quotationRequests,
    waiting: (row) => row.status === 'selection_submitted',
    askedBy: (row, data) => proposersOf(data, row),
    carryOut: (_, row, decided) => {
      row.status = decided.decision === 'approved' ? 'approved' : 'open';
      Object.assign(row.selection!, {
        decidedById: decided.byId,
        decidedAt: decided.at,
        decisionNote: decided.note,
      });
    },
    resource: 'quotation_request',
    target: 'quotations',
    view: (data, row, context) => quotationRequestView(data, row, context.session),
  }),

  change<FinanceReasonCommand, QuotationRequestRow>({
    path: '/procurement/quotation-requests/:requestId/cancellation',
    permission: buys,
    shape: { ...command, reason },
    find: findRequest,
    refusal: ({ data, row }) => {
      if (row.status === 'cancelled') return no('status', 'state');
      return orderFor(data, row.id) ? no('status', 'in_use') : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      row.status = 'cancelled';
      row.version += 1;
      written(data, context, 'status_changed', 'quotation_request', row, body.reason);
    },
    view: ({ context, data, row }) => quotationRequestView(data, row, context.session),
  }),

  /* ----------------------------------------------------------------- Orders */

  reading('/procurement/orders', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const wrong = filtersOf(
      request,
      {
        status: [
          'draft',
          'submitted',
          'approved',
          'rejected',
          'sent',
          'partially_received',
          'completed',
          'cancelled',
        ],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).orders)
      .filter(
        (row) =>
          matches(query.get('q'), row.number, ...both(supplierRef(data, row.supplierId).name)) &&
          (!query.get('supplierId') || row.supplierId === query.get('supplierId')) &&
          (!query.get('status') || statusOfOrder(data, row) === query.get('status')),
      )
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => orderView(data, row, context.session)), pageInfo };
  }),

  reading('/procurement/orders/:orderId', null, (context, _, params) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = findOrder(data, context, params);
    return row ? orderView(data, row, context.session) : missing();
  }),

  creation<PurchaseOrderInput, PurchaseOrderRow>({
    path: '/procurement/orders',
    permission: buys,
    shape: {
      quotationRequestId: shape.id,
      locationId: shape.id,
      expectedOn: shape.day,
      note: shape.words(500),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => store(data).orders.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const from = store(data).quotationRequests.find((row) => row.id === body.quotationRequestId);
      if (!from) return fieldsProblem({ quotationRequestId: 'unknown' });
      if (from.status !== 'approved') return conflict('quotationRequestId', 'not_approved');
      if (orderFor(data, from.id)) return conflict('quotationRequestId', 'in_use');
      if (!openLocation(data, body.locationId)) return fieldsProblem({ locationId: 'unknown' });
      if (body.expectedOn < today()) return fieldsProblem({ expectedOn: 'past' });
      const requisition = store(data).requisitions.find((row) => row.id === from.requisitionId)!;
      const chosen = from.quotations.find((row) => row.id === from.selection!.quotationId)!;
      const by = doing(context, clock.now);
      const head = nextDocument(data, 'PO', by.at);
      const row: PurchaseOrderRow = {
        ...head,
        version: 1,
        supplierId: chosen.supplierId,
        requisitionId: requisition.id,
        quotationRequestId: from.id,
        locationId: body.locationId,
        expectedOn: body.expectedOn,
        note: body.note.trim(),
        // The quantities somebody approved at the prices somebody approved. Neither is typed again.
        lines: requisition.lines.map(({ itemId, quantity }, index) => ({
          id: `${head.id}_${index + 1}`,
          itemId,
          quantity,
          cancelled: 0,
          unitPriceMinor: chosen.lines.find((line) => line.itemId === itemId)!.unitPriceMinor,
        })),
        status: 'draft',
        createdById: by.byId,
        createdAt: by.at,
        history: [],
      };
      note(row, 'created', by);
      store(data).orders.push(row);
      written(data, context, 'created', 'purchase_order', row);
      return row;
    },
    view: ({ context, data, row }) => orderView(data, row, context.session),
  }),

  change<FinanceCommand, PurchaseOrderRow>({
    path: '/procurement/orders/:orderId/submission',
    permission: buys,
    shape: command,
    find: findOrder,
    refusal: ({ context, data, row }) =>
      notYours({ createdById: row.createdById }, context) ??
      (statusOfOrder(data, row) === 'draft' ? null : no('status', 'not_a_draft')),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      row.status = 'submitted';
      row.version += 1;
      note(row, 'submitted', doing(context, clock.now));
      written(data, context, 'submitted', 'purchase_order', row);
      toApprove(data, row.number);
    },
    view: ({ context, data, row }) => orderView(data, row, context.session),
  }),

  decision<PurchaseOrderRow>({
    path: '/procurement/orders/:orderId/decision',
    param: 'orderId',
    permission: 'procurement.approve',
    rows: (data) => store(data).orders,
    waiting: (row, data) => statusOfOrder(data, row) === 'submitted',
    askedBy: (row, data) => buyersOf(data, row),
    carryOut: (_, row, decided) => {
      row.status = decided.decision;
      note(row, decided.decision, decided, decided.note);
    },
    resource: 'purchase_order',
    target: 'purchase_orders',
    view: (data, row, context) => orderView(data, row, context.session),
  }),

  change<FinanceCommand, PurchaseOrderRow>({
    path: '/procurement/orders/:orderId/dispatch',
    permission: buys,
    shape: command,
    find: findOrder,
    refusal: ({ data, row }) =>
      statusOfOrder(data, row) === 'approved' ? null : no('status', 'state'),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      row.status = 'sent';
      row.version += 1;
      note(row, 'sent', doing(context, clock.now));
      written(data, context, 'status_changed', 'purchase_order', row);
    },
    view: ({ context, data, row }) => orderView(data, row, context.session),
  }),

  change<OrderCancellation, PurchaseOrderRow>({
    path: '/procurement/orders/:orderId/cancellation',
    permission: buys,
    shape: { ...command, reason, lines: lines({ orderLineId: shape.id, quantity: units }) },
    find: findOrder,
    refusal: ({ data, body, row }) => {
      if (row.status === 'rejected') return no('status', 'state');
      if (body.lines.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
      const wrong = orderLineProblem(row, body.lines);
      if (wrong) return wrong;
      const open = orderLinesOf(data, row);
      const fields: Fields = {};
      body.lines.forEach((line, index) => {
        if (line.quantity > open.find((item) => item.id === line.orderLineId)!.outstanding) {
          fields[`lines.${index}.quantity`] = 'above_ordered';
        }
      });
      return Object.keys(fields).length > 0 ? { fields } : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      for (const line of body.lines) {
        row.lines.find((item) => item.id === line.orderLineId)!.cancelled += line.quantity;
      }
      row.version += 1;
      note(row, 'cancelled', doing(context, clock.now), body.reason);
      written(data, context, 'status_changed', 'purchase_order', row, body.reason);
    },
    view: ({ context, data, row }) => orderView(data, row, context.session),
  }),

  /* ------------------------------------------------------------- Deliveries */

  reading('/procurement/deliveries', null, (context, request) => {
    const denied = anyOf(
      'procurement.view',
      'procurement.receive',
      'procurement.approve',
      'finance.view',
    )(context);
    if (denied) return denied;
    const wrong = filtersOf(request, {}, []);
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).deliveries)
      .filter((row) => {
        const order = store(data).orders.find((item) => item.id === row.orderId)!;
        const { name } = supplierRef(data, order.supplierId);
        return (
          matches(query.get('q'), row.number, row.deliveryNote, order.number, ...both(name)) &&
          (!query.get('orderId') || row.orderId === query.get('orderId'))
        );
      })
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => deliveryView(data, row)), pageInfo };
  }),

  reading('/procurement/deliveries/:deliveryId', null, (context, _, { deliveryId }) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = store(data).deliveries.find((item) => item.id === deliveryId);
    return row ? deliveryView(data, row) : missing();
  }),

  creation<DeliveryInput, DeliveryRow>({
    path: '/procurement/deliveries',
    permission: 'procurement.receive',
    shape: {
      ...command,
      orderId: shape.id,
      locationId: shape.id,
      deliveryNote: shape.words(40, { required: true }),
      on: shape.day,
      note: shape.words(500),
      lines: lines({
        orderLineId: shape.id,
        accepted: someUnits,
        rejected: someUnits,
        damaged: someUnits,
        reason: shape.words(300),
      }),
    },
    find: (data, _, id) => store(data).deliveries.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const order = store(data).orders.find((row) => row.id === body.orderId);
      if (!order) return fieldsProblem({ orderId: 'unknown' });
      if (order.status !== 'approved' && order.status !== 'sent') {
        return conflict('orderId', 'not_approved');
      }
      if (!openLocation(data, body.locationId)) return fieldsProblem({ locationId: 'unknown' });
      if (body.on > today()) return fieldsProblem({ on: 'future' });
      if (body.on < order.createdAt.slice(0, 10)) return fieldsProblem({ on: 'before_order' });
      const wrong = orderLineProblem(order, body.lines);
      if (wrong) return wrong;
      const paper = body.deliveryNote.trim().toLowerCase();
      const twice = store(data).deliveries.some(
        (row) =>
          row.deliveryNote.toLowerCase() === paper &&
          store(data).orders.find((item) => item.id === row.orderId)!.supplierId ===
            order.supplierId,
      );
      if (twice) return fieldsProblem({ deliveryNote: 'duplicate' });
      const came = (line: DeliveryInput['lines'][number]) =>
        line.accepted + line.rejected + line.damaged;
      if (body.lines.every((line) => came(line) === 0)) {
        return fieldsProblem({ lines: 'nothing_chosen' });
      }
      const open = orderLinesOf(data, order);
      const over: Fields = {};
      const unclear: Fields = {};
      body.lines.forEach((line, index) => {
        if (came(line) > open.find((item) => item.id === line.orderLineId)!.outstanding) {
          over[`lines.${index}.accepted`] = 'above_ordered';
        }
        if (line.rejected + line.damaged > 0 && !line.reason.trim()) {
          unclear[`lines.${index}.reason`] = 'required';
        }
      });
      if (Object.keys(over).length > 0) return refused({ fields: over });
      if (Object.keys(unclear).length > 0) return fieldsProblem(unclear);
      if (body.version !== order.version) return stale();
      const row = receiveDelivery(data, order, body, doing(context, clock.now));
      order.version += 1;
      written(data, context, 'created', 'delivery', row);
      return row;
    },
    view: ({ data, row }) => deliveryView(data, row),
  }),

  /* ------------------------------------------------------- Back to a supplier */

  reading('/procurement/returns', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const wrong = filtersOf(request, { status: ['requested', 'approved', 'rejected'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : store(data).purchaseReturns)
      .filter((row) => !status || row.status === status)
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => purchaseReturnView(data, row, context.session)), pageInfo };
  }),

  reading('/procurement/returns/:returnId', null, (context, _, { returnId }) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = store(data).purchaseReturns.find((item) => item.id === returnId);
    return row ? purchaseReturnView(data, row, context.session) : missing();
  }),

  creation<PurchaseReturnInput, PurchaseReturnRow>({
    path: '/procurement/returns',
    permission: buys,
    shape: {
      deliveryId: shape.id,
      reason,
      lines: lines({ deliveryLineId: shape.id, quantity: units }),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => store(data).purchaseReturns.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const delivery = store(data).deliveries.find((row) => row.id === body.deliveryId);
      if (!delivery) return fieldsProblem({ deliveryId: 'unknown' });
      if (body.lines.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
      const there = deliveryView(data, delivery).lines;
      const fields: Fields = {};
      const short: Fields = {};
      body.lines.forEach((line, index) => {
        const own = there.find((item) => item.id === line.deliveryLineId);
        const first = body.lines.findIndex((item) => item.deliveryLineId === line.deliveryLineId);
        if (!own) fields[`lines.${index}.deliveryLineId`] = 'unknown';
        else if (first !== index) fields[`lines.${index}.deliveryLineId`] = 'twice';
        else if (line.quantity > own.returnable) short[`lines.${index}.quantity`] = 'not_there';
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (Object.keys(short).length > 0) return refused({ fields: short });
      const by = doing(context, clock.now);
      const row: PurchaseReturnRow = {
        ...nextDocument(data, 'PRT', by.at),
        ...asked(by),
        reason: body.reason.trim(),
        deliveryId: delivery.id,
        lines: body.lines.map((line) => ({
          ...line,
          itemId: delivery.lines.find((item) => item.id === line.deliveryLineId)!.itemId,
          unvalued: 0,
          valueMinor: 0,
        })),
        credits: [],
      };
      store(data).purchaseReturns.push(row);
      written(data, context, 'submitted', 'purchase_return', row, row.reason);
      toApprove(data, row.number);
      return row;
    },
    view: ({ context, data, row }) => purchaseReturnView(data, row, context.session),
  }),

  decision<PurchaseReturnRow>({
    path: '/procurement/returns/:returnId/decision',
    param: 'returnId',
    permission: 'procurement.approve',
    rows: (data) => store(data).purchaseReturns,
    waiting: (row) => row.status === 'requested',
    askedBy: (row) => [row.requestedById],
    carryOut: (data, row, decided) => {
      if (decided.decision === 'approved') {
        const ids = row.lines.map((line) => line.itemId);
        const refusal = watchingStock(data, ids, () =>
          sendBack(data, row, { at: decided.at, byId: decided.byId }),
        );
        if (refusal) return refusal;
      }
      settle(row, decided);
    },
    resource: 'purchase_return',
    target: 'purchase_orders',
    view: (data, row, context) => purchaseReturnView(data, row, context.session),
  }),
];

function findRequest(data: Dataset, _: Context, { requestId }: Record<string, string>) {
  return store(data).quotationRequests.find((row) => row.id === requestId);
}
function findOrder(data: Dataset, _: Context, { orderId }: Record<string, string>) {
  return store(data).orders.find((row) => row.id === orderId);
}

/** Lines that belong to another order, or name the same one twice. */
export function orderLineProblem(
  order: PurchaseOrderRow,
  rows: readonly { orderLineId: string }[],
) {
  const fields: Fields = {};
  rows.forEach(({ orderLineId }, index) => {
    const first = rows.findIndex((row) => row.orderLineId === orderLineId);
    if (!order.lines.some((line) => line.id === orderLineId)) {
      fields[`lines.${index}.orderLineId`] = 'unknown';
    } else if (first !== index) fields[`lines.${index}.orderLineId`] = 'twice';
  });
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}
