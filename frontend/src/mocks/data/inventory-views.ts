import type {
  AssetReference,
  Delivery,
  InventoryApproval,
  ItemRef,
  LocalizedText,
  NamedRef,
  PayableAdjustment,
  Permission,
  PurchaseOrder,
  PurchaseReturn,
  QuotationRequest,
  Requisition,
  RequisitionLine,
  Sale,
  SaleReturn,
  Session,
  StockAdjustment,
  StockCount,
  StockIssue,
  StockItem,
  StockItemDetail,
  StockMovement,
  StockTransfer,
  StoreStudent,
  Supplier,
  SupplierDetail,
  SupplierInvoice,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { sumOf } from '@/platform/finance/money';
import { outstandingOf, saleStatus } from '@/platform/inventory/rules';
import { today } from '../clock';
import type {
  AskedRow,
  CostLineRow,
  DeliveryRow,
  HistoryRow,
  PayableAdjustmentRow,
  PurchaseOrderRow,
  PurchaseReturnRow,
  QuotationRequestRow,
  QuotationRow,
  RequisitionLineRow,
  RequisitionRow,
  SaleReturnRow,
  SaleRow,
  StockAdjustmentRow,
  StockCountRow,
  StockIssueRow,
  StockItemRow,
  StockTransferRow,
  SupplierInvoiceRow,
  SupplierRow,
} from './inventory-types';
import { actorName, plain, sectionName } from './names';
import {
  matchOf,
  onOrderOf,
  orderLinesOf,
  orderTotal,
  payableOf,
  payablesOf,
  statusOfInvoice,
  statusOfOrder,
} from './procurement';
import { journalsOf, lastCostOf, levelOf, stockOf, type Stock } from './stock';
import { refundFor, returnedOf, saleTotal, stillThere } from './stock-work';
import { mainEnrollment, memberOf, sectionOf } from './students';
import type { Dataset } from './types';

export const may = (session: Session, permission: Permission) => canEverywhere(session, permission);
const isMe = (session: Session, id: string) => session.user.id === id;
const someone = (data: Dataset, id: string | null) => (id ? actorName(data, id) : null);

type Listed = { id: string; name: LocalizedText };
const named = (rows: readonly Listed[], id: string): NamedRef => ({
  id,
  name: rows.find((row) => row.id === id)?.name ?? plain('—'),
});
export const locationRef = (data: Dataset, id: string) => named(data.inventory.locations, id);
export const supplierRef = (data: Dataset, id: string) => named(data.inventory.suppliers, id);
export const documentRef = <Row extends { id: string; number: string }>(
  rows: readonly Row[],
  id: string,
) => {
  const row = rows.find((item) => item.id === id)!;
  return { id: row.id, number: row.number };
};

export function itemRef(data: Dataset, id: string): ItemRef {
  const item = data.inventory.items.find((row) => row.id === id)!;
  const { name } = named(data.inventory.units, item.unitId);
  return { id, sku: item.sku, name: item.name, unit: name };
}

const historyView = (data: Dataset, rows: readonly HistoryRow[]) =>
  rows.map(({ byId, ...row }) => ({ ...row, by: actorName(data, byId) }));

/** Who asked, who decided, and whether the reader is the one who has to. */
const askedView = (data: Dataset, row: AskedRow, session: Session, permission: Permission) => {
  const own = isMe(session, row.requestedById);
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    reason: row.reason,
    status: row.status,
    requestedBy: actorName(data, row.requestedById),
    requestedAt: row.requestedAt,
    decidedBy: someone(data, row.decidedById),
    decidedAt: row.decidedAt,
    decisionNote: row.decisionNote,
    own,
    mayDecide: row.status === 'requested' && !own && may(session, permission),
  };
};

/* --------------------------------------------------------------------- Stock */

export function itemView(data: Dataset, stock: Stock, row: StockItemRow): StockItem {
  const { inventory } = data;
  const level = levelOf(stock, row.id);
  const { id, version, sku, barcode, name, kind, priceMinor } = row;
  const { reorderLevel, reorderQuantity, status } = row;
  return {
    id,
    version,
    sku,
    barcode,
    name,
    category: named(inventory.categories, row.categoryId),
    unit: named(inventory.units, row.unitId),
    kind,
    priceMinor,
    reorderLevel,
    reorderQuantity,
    status,
    ...level,
    onOrder: onOrderOf(data, id),
    low: status === 'active' && reorderLevel > 0 && level.onHand <= reorderLevel,
  };
}

export function itemDetailView(data: Dataset, row: StockItemRow): StockItemDetail {
  const stock = stockOf(data);
  return {
    item: itemView(data, stock, row),
    places: data.inventory.locations
      .map(({ id, name }) => ({ location: { id, name }, ...levelOf(stock, row.id, id) }))
      .filter((place) => place.onHand > 0 || place.reserved > 0),
    lots: stock.lots
      .filter((lot) => lot.itemId === row.id)
      .map((lot) => ({
        id: lot.id,
        location: locationRef(data, lot.locationId),
        receivedOn: lot.receivedAt.slice(0, 10),
        quantity: lot.quantity,
        valueMinor: lot.valued ? lot.valueMinor : null,
      })),
    lastCostMinor: lastCostOf(data, row.id),
  };
}

/** The oldest first, because each one also says what was on hand after it. */
export function movementViews(data: Dataset): StockMovement[] {
  const onHand = new Map<string, number>();
  const valued = new Map(data.inventory.lots.map((lot) => [lot.id, lot.valued]));
  return data.inventory.movements.map((row) => {
    const quantity = sumOf(row.lines, (line) => line.quantity);
    const balance = (onHand.get(row.itemId) ?? 0) + quantity;
    onHand.set(row.itemId, balance);
    const priced = row.lines.some((line) => valued.get(line.lotId));
    return {
      id: row.id,
      number: row.number,
      kind: row.kind,
      at: row.at,
      item: itemRef(data, row.itemId),
      location: locationRef(data, row.locationId),
      quantity,
      valueMinor: priced ? sumOf(row.lines, (line) => line.valueMinor) : null,
      balance,
      source: row.source,
      by: actorName(data, row.byId),
      note: row.note,
    };
  });
}

const costLines = (data: Dataset, lines: readonly CostLineRow[]) =>
  lines.map(({ itemId, quantity, costMinor }) => ({
    item: itemRef(data, itemId),
    quantity,
    costMinor,
  }));

export const issueView = (data: Dataset, row: StockIssueRow): StockIssue => ({
  id: row.id,
  number: row.number,
  at: row.at,
  location: locationRef(data, row.locationId),
  department: row.department,
  recipient: row.recipient,
  purpose: row.purpose,
  lines: costLines(data, row.lines),
  costMinor: sumOf(row.lines, (line) => line.costMinor),
  by: actorName(data, row.byId),
});

export const transferView = (data: Dataset, row: StockTransferRow): StockTransfer => ({
  id: row.id,
  number: row.number,
  at: row.at,
  from: locationRef(data, row.fromId),
  to: locationRef(data, row.toId),
  note: row.note,
  lines: costLines(data, row.lines),
  by: actorName(data, row.byId),
});

export const countView = (data: Dataset, row: StockCountRow): StockCount => ({
  id: row.id,
  number: row.number,
  at: row.at,
  location: locationRef(data, row.locationId),
  note: row.note,
  lines: row.lines.map(({ itemId, ...line }) => ({ item: itemRef(data, itemId), ...line })),
  by: actorName(data, row.byId),
  adjustment: row.adjustmentId ? documentRef(data.inventory.adjustments, row.adjustmentId) : null,
});

export const adjustmentView = (
  data: Dataset,
  row: StockAdjustmentRow,
  session: Session,
): StockAdjustment => ({
  ...askedView(data, row, session, 'inventory.approve'),
  kind: row.kind,
  location: locationRef(data, row.locationId),
  lines: row.lines.map(({ itemId, ...line }) => ({ item: itemRef(data, itemId), ...line })),
});

export const assetViews = (data: Dataset): AssetReference[] =>
  data.inventory.issues
    .flatMap((issue) =>
      issue.lines
        .filter(
          (line) => data.inventory.items.find((item) => item.id === line.itemId)!.kind === 'asset',
        )
        .map((line) => ({
          id: line.id,
          item: itemRef(data, line.itemId),
          quantity: line.quantity,
          valueMinor: line.costMinor,
          issuedOn: issue.at.slice(0, 10),
          issue: { id: issue.id, number: issue.number },
          department: issue.department,
          recipient: issue.recipient,
        })),
    )
    .reverse();

/* ----------------------------------------------------------------- Suppliers */

/** Where a supplier is paid concerns whoever pays, not whoever buys. */
export const readsPayment = (session: Session) =>
  may(session, 'suppliers.payment') || may(session, 'finance.account');

export function supplierView(data: Dataset, row: SupplierRow, session: Session): Supplier {
  const { invoices, left } = payablesOf(data);
  const reads = readsPayment(session);
  const { payment, ...rest } = row;
  return {
    ...rest,
    balanceMinor: sumOf(
      invoices.filter((item) => item.supplierId === row.id),
      (item) => item.dueMinor,
    ),
    creditMinor: left.get(row.id) ?? 0,
    openOrders: data.inventory.orders.filter(
      (order) =>
        order.supplierId === row.id &&
        (order.status === 'approved' || order.status === 'sent') &&
        orderLinesOf(data, order).some((line) => line.outstanding > 0),
    ).length,
    payment: reads ? payment : null,
    paymentHidden: !reads,
    mayChangePayment: may(session, 'suppliers.payment'),
  };
}

export function supplierDetailView(
  data: Dataset,
  row: SupplierRow,
  session: Session,
): SupplierDetail {
  const { inventory } = data;
  const orders = inventory.orders.filter((order) => order.supplierId === row.id);
  const placed = orders.filter((order) => order.status === 'approved' || order.status === 'sent');
  const invoices = payablesOf(data).invoices.filter((item) => item.supplierId === row.id);
  const own = new Set(invoices.map((item) => item.id));
  const lines = [
    ...invoices.map((item) => {
      const invoice = inventory.invoices.find((entry) => entry.id === item.id)!;
      return {
        id: invoice.id,
        kind: 'invoice' as const,
        number: invoice.number,
        at: invoice.decidedAt!,
        amountMinor: item.approvedMinor,
      };
    }),
    ...inventory.payments
      .filter((payment) => payment.supplierId === row.id)
      .map((payment) => ({
        id: payment.id,
        kind: 'payment' as const,
        number: payment.number,
        at: payment.at,
        amountMinor: -payment.amountMinor,
      })),
    ...inventory.purchaseReturns
      .filter(
        (item) => item.status === 'approved' && item.credits.some((c) => own.has(c.invoiceId)),
      )
      .map((item) => ({
        id: item.id,
        kind: 'credit' as const,
        number: item.number,
        at: item.decidedAt!,
        amountMinor: -sumOf(item.credits, (credit) => credit.amountMinor),
      })),
    ...inventory.payableAdjustments
      .filter((item) => item.status === 'approved' && own.has(item.invoiceId))
      .map((item) => ({
        id: item.id,
        kind: item.direction === 'less' ? ('credit' as const) : ('charge' as const),
        number: item.number,
        at: item.decidedAt!,
        amountMinor: item.direction === 'less' ? -item.amountMinor : item.amountMinor,
      })),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.number.localeCompare(b.number));
  let balanceMinor = 0;
  const transactions = lines.map(({ at, ...line }) => {
    balanceMinor += line.amountMinor;
    return { ...line, on: at.slice(0, 10), balanceMinor };
  });
  const totalOf = (kinds: readonly string[]) =>
    sumOf(
      lines.filter((line) => kinds.includes(line.kind)),
      (line) => Math.abs(line.amountMinor),
    );
  return {
    supplier: supplierView(data, row, session),
    orders: orders
      .map((order) => ({
        id: order.id,
        number: order.number,
        on: order.createdAt.slice(0, 10),
        totalMinor: orderTotal(order),
        status: statusOfOrder(data, order),
      }))
      .reverse(),
    transactions: transactions.reverse(),
    totals: {
      orderedMinor: sumOf(placed, orderTotal),
      invoicedMinor: totalOf(['invoice', 'charge']),
      paidMinor: totalOf(['payment']),
      creditedMinor: totalOf(['credit']),
    },
  };
}

/* ---------------------------------------------------------------- Purchasing */

const requisitionLines = (data: Dataset, lines: readonly RequisitionLineRow[]): RequisitionLine[] =>
  lines.map(({ itemId, quantity, estimatedUnitMinor }) => ({
    item: itemRef(data, itemId),
    quantity,
    estimatedUnitMinor,
    estimatedMinor: quantity * estimatedUnitMinor,
  }));
export const estimateOf = (row: RequisitionRow) =>
  sumOf(row.lines, (line) => line.quantity * line.estimatedUnitMinor);

/** Whoever asked for the goods or proposed the step. None of them may approve it. */
export const proposersOf = (data: Dataset, row: QuotationRequestRow) => [
  requisitionOf(data, row.requisitionId).requestedById,
  row.selection?.byId ?? row.createdById,
];
export const buyersOf = (data: Dataset, row: PurchaseOrderRow) => [
  requisitionOf(data, row.requisitionId).requestedById,
  row.createdById,
];

/** The request for quotations that is in use. A cancelled one makes room for another. */
export const quotationRequestFor = (data: Dataset, requisitionId: string) =>
  data.inventory.quotationRequests.find(
    (row) => row.requisitionId === requisitionId && row.status !== 'cancelled',
  );
/** The order in use. A refused or fully cancelled one makes room for another. */
export const orderFor = (data: Dataset, quotationRequestId: string) =>
  data.inventory.orders.find(
    (row) =>
      row.quotationRequestId === quotationRequestId &&
      !['rejected', 'cancelled'].includes(statusOfOrder(data, row)),
  );
const refOf = (row: { id: string; number: string } | undefined) =>
  row ? { id: row.id, number: row.number } : null;

export function requisitionView(data: Dataset, row: RequisitionRow, session: Session): Requisition {
  const own = isMe(session, row.requestedById);
  const asked = quotationRequestFor(data, row.id);
  const buys = may(session, 'procurement.manage');
  const steps: Requisition['steps'] = [];
  if (row.status === 'draft' && own) steps.push('edit', 'submit');
  if (row.status === 'submitted' && !own && may(session, 'procurement.approve')) {
    steps.push('decide');
  }
  if (row.status === 'approved' && !asked && buys) steps.push('request_quotations');
  if (['draft', 'submitted', 'approved'].includes(row.status) && !asked && own) {
    steps.push('cancel');
  }
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    department: row.department,
    costCentre: row.costCentre,
    purpose: row.purpose,
    neededOn: row.neededOn,
    lines: requisitionLines(data, row.lines),
    estimatedMinor: estimateOf(row),
    status: row.status,
    requestedBy: actorName(data, row.requestedById),
    createdAt: row.createdAt,
    history: historyView(data, row.history),
    quotationRequest: refOf(asked),
    order: refOf(asked && orderFor(data, asked.id)),
    own,
    steps,
  };
}

export const requisitionOf = (data: Dataset, id: string) =>
  data.inventory.requisitions.find((row) => row.id === id)!;

export const quotationTotal = (requisition: RequisitionRow, row: QuotationRow) =>
  sumOf(
    row.lines,
    (line) =>
      line.unitPriceMinor * requisition.lines.find((item) => item.itemId === line.itemId)!.quantity,
  );

export function quotationRequestView(
  data: Dataset,
  row: QuotationRequestRow,
  session: Session,
): QuotationRequest {
  const requisition = requisitionOf(data, row.requisitionId);
  const totals = row.quotations.map((item) => quotationTotal(requisition, item));
  const { selection } = row;
  const own = proposersOf(data, row).includes(session.user.id);
  const buys = may(session, 'procurement.manage');
  const order = orderFor(data, row.id);
  const steps: QuotationRequest['steps'] = [];
  if (row.status === 'open' && buys) {
    if (row.quotations.length < row.supplierIds.length) steps.push('add_quotation');
    if (row.quotations.length > 0) steps.push('select');
  }
  if (row.status === 'selection_submitted' && !own && may(session, 'procurement.approve')) {
    steps.push('decide');
  }
  if (row.status === 'approved' && !order && buys) steps.push('create_order');
  if (row.status !== 'cancelled' && !order && buys) steps.push('cancel');
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    requisition: { id: requisition.id, number: requisition.number },
    department: requisition.department,
    purpose: requisition.purpose,
    closesOn: row.closesOn,
    note: row.note,
    suppliers: row.supplierIds.map((id) => supplierRef(data, id)),
    lines: requisitionLines(data, requisition.lines),
    quotations: row.quotations.map((item, index) => ({
      id: item.id,
      supplier: supplierRef(data, item.supplierId),
      reference: item.reference,
      lines: item.lines.map((line) => ({
        ...line,
        totalMinor:
          line.unitPriceMinor *
          requisition.lines.find((entry) => entry.itemId === line.itemId)!.quantity,
      })),
      totalMinor: totals[index]!,
      deliveryDays: item.deliveryDays,
      quality: item.quality,
      terms: item.terms,
      validUntil: item.validUntil,
      recordedBy: actorName(data, item.recordedById),
      recordedAt: item.recordedAt,
      cheapest: totals[index] === Math.min(...totals),
      fastest: item.deliveryDays === Math.min(...row.quotations.map((q) => q.deliveryDays)),
      bestQuality: item.quality === Math.max(...row.quotations.map((q) => q.quality)),
      expired: item.validUntil < today(),
    })),
    status: row.status,
    selection: selection && {
      quotationId: selection.quotationId,
      justification: selection.justification,
      by: actorName(data, selection.byId),
      at: selection.at,
      decidedBy: someone(data, selection.decidedById),
      decidedAt: selection.decidedAt,
      decisionNote: selection.decisionNote,
    },
    order: refOf(order),
    createdBy: actorName(data, row.createdById),
    createdAt: row.createdAt,
    own,
    steps,
  };
}

const refsOf = (rows: readonly { id: string; number: string; orderId: string }[], id: string) =>
  rows.filter((row) => row.orderId === id).map(({ id: rowId, number }) => ({ id: rowId, number }));

export function orderView(data: Dataset, row: PurchaseOrderRow, session: Session): PurchaseOrder {
  const { inventory } = data;
  const lines = orderLinesOf(data, row);
  const status = statusOfOrder(data, row);
  const own = buyersOf(data, row).includes(session.user.id);
  const buys = may(session, 'procurement.manage');
  const active = row.status === 'approved' || row.status === 'sent';
  const open = lines.some((line) => line.outstanding > 0);
  const steps: PurchaseOrder['steps'] = [];
  if (status === 'draft' && isMe(session, row.createdById)) steps.push('submit');
  if (status === 'submitted' && !own && may(session, 'procurement.approve')) steps.push('decide');
  if (status === 'approved' && buys) steps.push('send');
  if (active && open && may(session, 'procurement.receive')) steps.push('receive');
  if (active && lines.some((line) => line.accepted > 0 && line.toInvoice > 0) && buys) {
    steps.push('invoice');
  }
  if (row.status !== 'rejected' && open && buys) steps.push('cancel');
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    supplier: supplierRef(data, row.supplierId),
    requisition: documentRef(inventory.requisitions, row.requisitionId),
    quotationRequest: documentRef(inventory.quotationRequests, row.quotationRequestId),
    location: locationRef(data, row.locationId),
    expectedOn: row.expectedOn,
    note: row.note,
    lines: lines.map(({ itemId, ...line }) => ({
      ...line,
      item: itemRef(data, itemId),
      totalMinor: (line.ordered - line.cancelled) * line.unitPriceMinor,
    })),
    totalMinor: orderTotal(row),
    status,
    late: active && open && row.expectedOn < today(),
    createdBy: actorName(data, row.createdById),
    createdAt: row.createdAt,
    history: historyView(data, row.history),
    deliveries: refsOf(inventory.deliveries, row.id),
    invoices: refsOf(inventory.invoices, row.id),
    own,
    steps,
  };
}

export function deliveryView(data: Dataset, row: DeliveryRow): Delivery {
  const { orders, purchaseReturns } = data.inventory;
  const order = orders.find((item) => item.id === row.orderId)!;
  const back = purchaseReturns.filter((item) => item.status !== 'rejected');
  return {
    id: row.id,
    number: row.number,
    order: { id: order.id, number: order.number },
    supplier: supplierRef(data, order.supplierId),
    location: locationRef(data, row.locationId),
    deliveryNote: row.deliveryNote,
    on: row.on,
    at: row.at,
    by: actorName(data, row.byId),
    note: row.note,
    lines: row.lines.map(({ itemId, ...line }) => {
      const sent = back
        .flatMap((item) => item.lines.map((entry) => ({ ...entry, status: item.status })))
        .filter((entry) => entry.deliveryLineId === line.id);
      const waiting = sumOf(
        sent.filter((entry) => entry.status === 'requested'),
        (entry) => entry.quantity,
      );
      return {
        ...line,
        item: itemRef(data, itemId),
        returned: sumOf(
          sent.filter((entry) => entry.status === 'approved'),
          (entry) => entry.quantity,
        ),
        returnable: Math.max(0, stillThere(data, row, line.id).quantity - waiting),
      };
    }),
  };
}

export function purchaseReturnView(
  data: Dataset,
  row: PurchaseReturnRow,
  session: Session,
): PurchaseReturn {
  const { deliveries, orders } = data.inventory;
  const delivery = deliveries.find((item) => item.id === row.deliveryId)!;
  const order = orders.find((item) => item.id === delivery.orderId)!;
  const done = row.status === 'approved';
  return {
    ...askedView(data, row, session, 'procurement.approve'),
    delivery: { id: delivery.id, number: delivery.number },
    supplier: supplierRef(data, order.supplierId),
    location: locationRef(data, delivery.locationId),
    lines: row.lines.map((line) => ({
      item: itemRef(data, line.itemId),
      quantity: line.quantity,
      valueMinor: done ? line.valueMinor : null,
    })),
    creditMinor: done ? sumOf(row.credits, (credit) => credit.amountMinor) : null,
  };
}

export function payableAdjustmentView(
  data: Dataset,
  row: PayableAdjustmentRow,
  session: Session,
): PayableAdjustment {
  const invoice = data.inventory.invoices.find((item) => item.id === row.invoiceId)!;
  return {
    ...askedView(data, row, session, 'finance.approve'),
    invoice: { id: invoice.id, number: invoice.number },
    supplier: supplierRef(data, invoice.supplierId),
    direction: row.direction,
    amountMinor: row.amountMinor,
  };
}

export const claimOf = (row: SupplierInvoiceRow) =>
  sumOf(row.lines, (line) => line.quantity * line.unitPriceMinor);

export function supplierInvoiceView(
  data: Dataset,
  row: SupplierInvoiceRow,
  session: Session,
): SupplierInvoice {
  const { inventory } = data;
  const { approvedMinor, adjustedMinor, creditedMinor, paidMinor, dueMinor } = payableOf(data, row);
  const match = matchOf(data, row);
  const own = isMe(session, row.recordedById);
  const approved = row.decision === 'approved';
  const payments = inventory.payments.filter((item) => item.invoiceId === row.id);
  const steps: SupplierInvoice['steps'] = [];
  if (row.decision === 'waiting' && !own && may(session, 'procurement.approve')) {
    steps.push('decide');
  }
  if (approved && dueMinor > 0 && may(session, 'finance.account')) {
    if (row.decidedById !== session.user.id) steps.push('pay');
  }
  if (approved && may(session, 'finance.account')) steps.push('adjust');
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    supplierNumber: row.supplierNumber,
    supplier: supplierRef(data, row.supplierId),
    order: documentRef(inventory.orders, row.orderId),
    on: row.on,
    dueOn: row.dueOn,
    lines: match.map(({ line, ordered, accepted, toInvoice, orderPriceMinor, problems }) => ({
      id: line.id,
      orderLineId: line.orderLineId,
      item: itemRef(data, line.itemId),
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      totalMinor: line.quantity * line.unitPriceMinor,
      ordered,
      accepted,
      toInvoice,
      orderPriceMinor,
      problems,
      approvedQuantity: line.approvedQuantity,
      approvedUnitMinor: line.approvedUnitMinor,
    })),
    claimedMinor: claimOf(row),
    approvedMinor: approved ? approvedMinor : null,
    adjustedMinor,
    creditedMinor,
    paidMinor,
    dueMinor,
    status: statusOfInvoice(data, row),
    matched: match.every((line) => line.problems.length === 0),
    recordedBy: actorName(data, row.recordedById),
    recordedAt: row.recordedAt,
    decidedBy: someone(data, row.decidedById),
    decidedAt: row.decidedAt,
    decisionNote: row.decisionNote,
    payments: payments.map((item) => ({
      id: item.id,
      number: item.number,
      on: item.at.slice(0, 10),
      amountMinor: item.amountMinor,
      from: item.from,
      reference: item.reference,
      by: actorName(data, item.byId),
      journal: documentRef(data.journals, item.journalId),
    })),
    adjustments: inventory.payableAdjustments
      .filter((item) => item.invoiceId === row.id)
      .map((item) => payableAdjustmentView(data, item, session)),
    journals: journalsOf(
      data,
      row.id,
      ...payments.map((item) => item.id),
      ...inventory.payableAdjustments
        .filter((item) => item.invoiceId === row.id)
        .map((item) => item.id),
    ),
    own,
    steps,
  };
}

/* --------------------------------------------------------------------- Store */

/** Enough to be sure it is the right child, and nothing more about them. */
export function storeStudentView(data: Dataset, id: string): StoreStudent {
  const row = data.students.find((item) => item.id === id)!;
  const member = memberOf(data, row);
  const main = mainEnrollment(data, id);
  return {
    id,
    name: data.people[member.userId]!.name,
    institutionalId: member.institutionalId,
    section: main ? sectionName(data, sectionOf(data, main)) : null,
  };
}

export function saleReturnView(data: Dataset, row: SaleReturnRow, session: Session): SaleReturn {
  const sale = data.inventory.sales.find((item) => item.id === row.saleId)!;
  return {
    ...askedView(data, row, session, 'store.authorize'),
    sale: { id: sale.id, number: sale.number },
    kind: row.kind,
    lines: row.lines.map((line) => ({
      saleLineId: line.saleLineId,
      item: itemRef(data, line.itemId),
      quantity: line.quantity,
      condition: line.condition,
      amountMinor: line.amountMinor,
    })),
    amountMinor: sumOf(row.lines, (line) => line.amountMinor),
    method: sale.method,
  };
}

export const statusOfSale = (data: Dataset, row: SaleRow) =>
  saleStatus(
    row.status,
    row.lines.map((line) => ({ quantity: line.quantity, returned: returnedOf(data, line.id) })),
    data.inventory.saleReturns.some(
      (item) => item.saleId === row.id && item.kind === 'void' && item.status === 'approved',
    ),
  );

export const refundedOf = (data: Dataset, saleId: string) =>
  sumOf(
    data.inventory.saleReturns.filter((row) => row.saleId === saleId && row.status === 'approved'),
    (row) => sumOf(row.lines, (line) => line.amountMinor),
  );

export function saleView(data: Dataset, row: SaleRow, session: Session): Sale {
  const returns = data.inventory.saleReturns.filter((item) => item.saleId === row.id);
  const totalMinor = saleTotal(row);
  const paid = row.status === 'completed';
  const lines = row.lines.map((line) => {
    const { id, itemId, quantity, unitPriceMinor, discountMinor, taken } = line;
    return {
      id,
      item: itemRef(data, itemId),
      quantity,
      unitPriceMinor,
      discountMinor,
      totalMinor: refundFor(line, 0, quantity),
      returnable: paid ? quantity - returnedOf(data, id, { waiting: true }) : 0,
      costMinor:
        paid && may(session, 'store.report') ? sumOf(taken, (part) => part.valueMinor) : null,
    };
  });
  const asks = may(session, 'store.sell') || may(session, 'store.authorize');
  const steps: Sale['steps'] = [];
  if (row.status === 'pending' && may(session, 'store.sell')) {
    steps.push('confirm_payment', 'cancel');
  }
  if (paid && asks && lines.some((line) => line.returnable > 0)) {
    steps.push('return');
    const untouched = !returns.some((item) => item.status !== 'rejected');
    if (untouched && row.completedAt!.slice(0, 10) === today()) steps.push('void');
  }
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    location: locationRef(data, row.locationId),
    at: row.at,
    cashier: actorName(data, row.cashierId),
    student: row.studentId ? storeStudentView(data, row.studentId) : null,
    customerName: row.customerName,
    lines,
    grossMinor: sumOf(row.lines, (line) => line.quantity * line.unitPriceMinor),
    discountMinor: sumOf(row.lines, (line) => line.discountMinor),
    discountReason: row.discountReason,
    totalMinor,
    refundedMinor: refundedOf(data, row.id),
    method: row.method,
    receivedMinor: row.receivedMinor,
    changeMinor: row.receivedMinor === null ? null : row.receivedMinor - totalMinor,
    status: statusOfSale(data, row),
    completedAt: row.completedAt,
    receiptNumber: row.receiptNumber,
    returns: returns.map((item) => saleReturnView(data, item, session)),
    journals: may(session, 'finance.view')
      ? journalsOf(data, row.id, ...returns.map((item) => item.id))
      : [],
    steps,
  };
}

/* ----------------------------------------------------------------- Approvals */

/** Everything that waits for a decision the reader has the right to take, the oldest first. */
export function approvalsFor(data: Dataset, session: Session): InventoryApproval[] {
  const { inventory } = data;
  const found: InventoryApproval[] = [];
  const add = (
    kind: InventoryApproval['kind'],
    row: { id: string; number: string },
    title: LocalizedText,
    byId: string,
    at: string,
    amountMinor: number | null,
    {
      parentId = null,
      own = isMe(session, byId),
    }: { parentId?: string | null; own?: boolean } = {},
  ) =>
    found.push({
      kind,
      id: row.id,
      number: row.number,
      title,
      by: actorName(data, byId),
      at,
      amountMinor,
      own,
      parentId,
    });
  const last = (rows: readonly HistoryRow[]) => rows.at(-1)!.at;
  if (may(session, 'procurement.approve')) {
    for (const row of inventory.requisitions) {
      if (row.status !== 'submitted') continue;
      add(
        'requisition',
        row,
        plain(row.purpose),
        row.requestedById,
        last(row.history),
        estimateOf(row),
      );
    }
    for (const row of inventory.quotationRequests) {
      if (row.status !== 'selection_submitted') continue;
      const { selection } = row;
      const chosen = row.quotations.find((item) => item.id === selection!.quotationId)!;
      const total = quotationTotal(requisitionOf(data, row.requisitionId), chosen);
      const { name } = supplierRef(data, chosen.supplierId);
      const own = proposersOf(data, row).includes(session.user.id);
      add('quotation', row, name, selection!.byId, selection!.at, total, { own });
    }
    for (const row of inventory.orders) {
      if (statusOfOrder(data, row) !== 'submitted') continue;
      const { name } = supplierRef(data, row.supplierId);
      const own = buyersOf(data, row).includes(session.user.id);
      add('order', row, name, row.createdById, last(row.history), orderTotal(row), { own });
    }
    for (const row of inventory.invoices) {
      if (row.decision !== 'waiting') continue;
      const { name } = supplierRef(data, row.supplierId);
      add('supplier_invoice', row, name, row.recordedById, row.recordedAt, claimOf(row));
    }
    for (const row of inventory.purchaseReturns) {
      if (row.status !== 'requested') continue;
      add('purchase_return', row, plain(row.reason), row.requestedById, row.requestedAt, null);
    }
  }
  if (may(session, 'inventory.approve')) {
    for (const row of inventory.adjustments) {
      if (row.status !== 'requested') continue;
      add('stock_adjustment', row, plain(row.reason), row.requestedById, row.requestedAt, null);
    }
  }
  if (may(session, 'finance.approve')) {
    for (const row of inventory.payableAdjustments) {
      if (row.status !== 'requested') continue;
      const { reason, requestedById, requestedAt, amountMinor, invoiceId } = row;
      const title = plain(reason);
      const more = { parentId: invoiceId };
      add('payable_adjustment', row, title, requestedById, requestedAt, amountMinor, more);
    }
  }
  if (may(session, 'store.authorize')) {
    for (const row of inventory.saleReturns) {
      if (row.status !== 'requested') continue;
      const total = sumOf(row.lines, (line) => line.amountMinor);
      const { reason, requestedById, requestedAt, saleId } = row;
      const more = { parentId: saleId };
      add('sale_return', row, plain(reason), requestedById, requestedAt, total, more);
    }
  }
  return found.sort((a, b) => a.at.localeCompare(b.at) || a.number.localeCompare(b.number));
}

export const outstandingUnits = (data: Dataset, order: PurchaseOrderRow) =>
  sumOf(orderLinesOf(data, order), outstandingOf);
