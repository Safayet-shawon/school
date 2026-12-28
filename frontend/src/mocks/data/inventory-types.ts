import type {
  Department,
  ItemKind,
  LocalizedText,
  PaymentMethod,
  ProcurementEvent,
  ReturnCondition,
  SaleReturnKind,
  StockAdjustmentKind,
  StockDecisionStatus,
  StockLocationKind,
  StockMovementKind,
  StockSourceKind,
  SupplierPaymentInfo,
} from '@/api/types';

export interface StockListRow {
  id: string;
  version: number;
  name: LocalizedText;
}

export interface StockLocationRow extends StockListRow {
  kind: StockLocationKind;
  status: 'active' | 'archived';
}

export interface StockItemRow {
  id: string;
  version: number;
  sku: string;
  barcode: string | null;
  name: LocalizedText;
  categoryId: string;
  unitId: string;
  kind: ItemKind;
  priceMinor: number | null;
  reorderLevel: number;
  reorderQuantity: number;
  status: 'active' | 'archived';
}

/**
 * Goods that came together at one cost. Never changed after it was written: what is left of it
 * follows from the movements. A lot without an approved cost cannot leave the store.
 */
export interface StockLotRow {
  id: string;
  itemId: string;
  locationId: string;
  /** Decides who leaves first. Goods that move or come back keep their first day. */
  receivedAt: string;
  valued: boolean;
  /** The line of the delivery it came with, and the invoice that gave it its cost. */
  deliveryLineId: string | null;
  invoiceId: string | null;
}

export interface StockMovementRow {
  id: string;
  number: string;
  kind: StockMovementKind;
  at: string;
  byId: string;
  itemId: string;
  locationId: string;
  lines: { lotId: string; quantity: number; valueMinor: number }[];
  source: { kind: StockSourceKind; id: string; number: string };
  note: string;
}

interface Written {
  id: string;
  number: string;
  at: string;
  byId: string;
}

export interface CostLineRow {
  id: string;
  itemId: string;
  quantity: number;
  costMinor: number;
}

export interface StockIssueRow extends Written {
  locationId: string;
  department: Department;
  recipient: string;
  purpose: string;
  lines: CostLineRow[];
}

export interface StockTransferRow extends Written {
  fromId: string;
  toId: string;
  note: string;
  lines: CostLineRow[];
}

export interface StockCountRow extends Written {
  locationId: string;
  note: string;
  lines: { itemId: string; expected: number; counted: number }[];
  adjustmentId: string | null;
}

/** Somebody asks, and somebody else decides. */
export interface AskedRow {
  id: string;
  version: number;
  number: string;
  reason: string;
  status: StockDecisionStatus;
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

export interface StockAdjustmentRow extends AskedRow {
  kind: StockAdjustmentKind;
  locationId: string;
  lines: {
    itemId: string;
    quantity: number;
    unitCostMinor: number | null;
    valueMinor: number | null;
  }[];
}

export interface SupplierRow {
  id: string;
  version: number;
  name: LocalizedText;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  status: 'active' | 'archived';
  payment: SupplierPaymentInfo;
}

export type HistoryRow = Omit<ProcurementEvent, 'by'> & { byId: string };

export interface RequisitionLineRow {
  itemId: string;
  quantity: number;
  estimatedUnitMinor: number;
}

export interface RequisitionRow {
  id: string;
  version: number;
  number: string;
  department: Department;
  costCentre: string;
  purpose: string;
  neededOn: string;
  lines: RequisitionLineRow[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'cancelled';
  requestedById: string;
  createdAt: string;
  history: HistoryRow[];
}

export interface QuotationRow {
  id: string;
  supplierId: string;
  reference: string;
  lines: { itemId: string; unitPriceMinor: number }[];
  deliveryDays: number;
  quality: number;
  terms: string;
  validUntil: string;
  recordedById: string;
  recordedAt: string;
}

export interface QuotationRequestRow {
  id: string;
  version: number;
  number: string;
  requisitionId: string;
  supplierIds: string[];
  closesOn: string;
  note: string;
  quotations: QuotationRow[];
  status: 'open' | 'selection_submitted' | 'approved' | 'cancelled';
  selection: {
    quotationId: string;
    justification: string;
    byId: string;
    at: string;
    decidedById: string | null;
    decidedAt: string | null;
    decisionNote: string;
  } | null;
  createdById: string;
  createdAt: string;
}

export interface PurchaseOrderRow {
  id: string;
  version: number;
  number: string;
  supplierId: string;
  requisitionId: string;
  quotationRequestId: string;
  locationId: string;
  expectedOn: string;
  note: string;
  lines: {
    id: string;
    itemId: string;
    quantity: number;
    cancelled: number;
    unitPriceMinor: number;
  }[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'sent';
  createdById: string;
  createdAt: string;
  history: HistoryRow[];
}

export interface DeliveryRow extends Written {
  orderId: string;
  locationId: string;
  deliveryNote: string;
  on: string;
  note: string;
  lines: {
    id: string;
    orderLineId: string;
    itemId: string;
    accepted: number;
    rejected: number;
    damaged: number;
    reason: string;
  }[];
}

export interface PurchaseReturnRow extends AskedRow {
  deliveryId: string;
  lines: {
    deliveryLineId: string;
    itemId: string;
    quantity: number;
    /** Decided together with the approval: the part that had no cost yet, and the value of the rest. */
    unvalued: number;
    valueMinor: number;
  }[];
  /** What the supplier owes back, split over the invoices that gave the goods their cost. */
  credits: { invoiceId: string; amountMinor: number }[];
}

export interface SupplierInvoiceRow {
  id: string;
  version: number;
  number: string;
  supplierNumber: string;
  supplierId: string;
  orderId: string;
  on: string;
  dueOn: string;
  lines: {
    id: string;
    orderLineId: string;
    itemId: string;
    quantity: number;
    unitPriceMinor: number;
    approvedQuantity: number | null;
    approvedUnitMinor: number | null;
  }[];
  decision: 'waiting' | 'approved' | 'rejected';
  recordedById: string;
  recordedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

export interface SupplierPaymentRow extends Written {
  invoiceId: string;
  supplierId: string;
  amountMinor: number;
  from: 'cash' | 'bank';
  reference: string;
  journalId: string;
}

export interface PayableAdjustmentRow extends AskedRow {
  invoiceId: string;
  direction: 'less' | 'more';
  amountMinor: number;
}

export interface SaleLineRow {
  id: string;
  itemId: string;
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
  /** Which lots left and at what cost. Empty until the sale was paid. */
  taken: { lotId: string; receivedAt: string; quantity: number; valueMinor: number }[];
}

export interface SaleRow {
  id: string;
  version: number;
  number: string;
  locationId: string;
  at: string;
  cashierId: string;
  studentId: string | null;
  customerName: string;
  lines: SaleLineRow[];
  discountReason: string;
  method: PaymentMethod;
  receivedMinor: number | null;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  completedAt: string | null;
  receiptNumber: string | null;
}

export interface SaleReturnRow extends AskedRow {
  saleId: string;
  kind: SaleReturnKind;
  lines: {
    saleLineId: string;
    itemId: string;
    quantity: number;
    condition: ReturnCondition;
    amountMinor: number;
    costMinor: number;
  }[];
}

/**
 * Everything of the stores, purchasing and the counter in one place. Quantities, values and
 * states are never saved here: they follow from the movements and the documents.
 */
export interface InventoryRecords {
  categories: StockListRow[];
  units: StockListRow[];
  locations: StockLocationRow[];
  items: StockItemRow[];
  lots: StockLotRow[];
  movements: StockMovementRow[];
  issues: StockIssueRow[];
  relocations: StockTransferRow[];
  counts: StockCountRow[];
  adjustments: StockAdjustmentRow[];
  suppliers: SupplierRow[];
  requisitions: RequisitionRow[];
  quotationRequests: QuotationRequestRow[];
  orders: PurchaseOrderRow[];
  deliveries: DeliveryRow[];
  purchaseReturns: PurchaseReturnRow[];
  invoices: SupplierInvoiceRow[];
  payments: SupplierPaymentRow[];
  payableAdjustments: PayableAdjustmentRow[];
  sales: SaleRow[];
  saleReturns: SaleReturnRow[];
}

export interface InventoryData {
  inventory: InventoryRecords;
}
