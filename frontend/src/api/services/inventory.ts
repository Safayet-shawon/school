import { api } from '../client';
import type {
  DeliveryInput,
  Department,
  FinanceCommand,
  FinanceDecision,
  FinanceReasonCommand,
  ItemKind,
  OrderCancellation,
  PayableAdjustmentInput,
  PaymentMethod,
  PurchaseOrderInput,
  PurchaseOrderStatus,
  PurchaseReturnInput,
  QuotationInput,
  QuotationRequestInput,
  QuotationRequestStatus,
  QuotationSelectionInput,
  RecordStatus,
  RequisitionInput,
  RequisitionStatus,
  RequisitionUpdate,
  SaleInput,
  SalePaymentAnswer,
  SaleReturnInput,
  SaleStatus,
  StockAdjustmentInput,
  StockCountInput,
  StockDecisionStatus,
  StockIssueInput,
  StockItemInput,
  StockItemUpdate,
  StockListInput,
  StockListUpdate,
  StockLocationInput,
  StockLocationUpdate,
  StockMovementKind,
  StockTransferInput,
  SupplierInput,
  SupplierInvoiceDecision,
  SupplierInvoiceInput,
  SupplierInvoiceStatus,
  SupplierPaymentInfoInput,
  SupplierPaymentInput,
  SupplierUpdate,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export interface StockItemQuery extends Paging {
  q?: string;
  categoryId?: string;
  locationId?: string;
  kind?: ItemKind;
  status?: RecordStatus;
  level?: 'low' | 'none' | 'not_valued';
}
export interface MovementQuery extends Paging {
  q?: string;
  itemId?: string;
  locationId?: string;
  kind?: StockMovementKind;
  from?: string;
  to?: string;
}
export interface IssueQuery extends Paging {
  department?: Department;
}
export interface DecisionQuery extends Paging {
  status?: StockDecisionStatus;
}
export interface RequisitionQuery extends Paging {
  q?: string;
  status?: RequisitionStatus;
  department?: Department;
}
export interface QuotationQuery extends Paging {
  q?: string;
  status?: QuotationRequestStatus;
}
export interface OrderQuery extends Paging {
  q?: string;
  status?: PurchaseOrderStatus;
  supplierId?: string;
}
export interface DeliveryQuery extends Paging {
  q?: string;
  orderId?: string;
}
export interface SupplierInvoiceQuery extends Paging {
  q?: string;
  status?: SupplierInvoiceStatus;
  supplierId?: string;
}
export interface SupplierQuery extends Paging {
  q?: string;
  status?: RecordStatus;
}
export interface SaleQuery extends Paging {
  q?: string;
  status?: SaleStatus;
  method?: PaymentMethod;
  studentId?: string;
  from?: string;
  to?: string;
}
export interface SpanQuery {
  from?: string;
  to?: string;
}

type Signal = AbortSignal | undefined;

/** Goods in the stores. Every rule is decided by the API; this only names the requests. */
export const stockService = {
  overview: (signal?: Signal) => api.get('/inventory/overview', { signal }),
  approvals: (signal?: Signal) => api.get('/inventory/approvals', { signal }),
  report: (signal?: Signal) => api.get('/inventory/report', { signal }),

  setup: (signal?: Signal) => api.get('/inventory/setup', { signal }),
  addCategory: (body: StockListInput) => api.post('/inventory/categories', { body }),
  changeCategory: (entryId: string, body: StockListUpdate) =>
    api.put('/inventory/categories/{entryId}', { path: { entryId }, body }),
  addUnit: (body: StockListInput) => api.post('/inventory/units', { body }),
  changeUnit: (entryId: string, body: StockListUpdate) =>
    api.put('/inventory/units/{entryId}', { path: { entryId }, body }),
  addLocation: (body: StockLocationInput) => api.post('/inventory/locations', { body }),
  changeLocation: (entryId: string, body: StockLocationUpdate) =>
    api.put('/inventory/locations/{entryId}', { path: { entryId }, body }),

  items: (query: StockItemQuery, signal?: Signal) => api.get('/inventory/items', { query, signal }),
  item: (itemId: string, signal?: Signal) =>
    api.get('/inventory/items/{itemId}', { path: { itemId }, signal }),
  addItem: (body: StockItemInput) => api.post('/inventory/items', { body }),
  changeItem: (itemId: string, body: StockItemUpdate) =>
    api.put('/inventory/items/{itemId}', { path: { itemId }, body }),
  movements: (query: MovementQuery, signal?: Signal) =>
    api.get('/inventory/movements', { query, signal }),

  issues: (query: IssueQuery, signal?: Signal) => api.get('/inventory/issues', { query, signal }),
  issue: (body: StockIssueInput) => api.post('/inventory/issues', { body }),
  moves: (query: Paging, signal?: Signal) => api.get('/inventory/transfers', { query, signal }),
  move: (body: StockTransferInput) => api.post('/inventory/transfers', { body }),
  assets: (query: Paging, signal?: Signal) =>
    api.get('/inventory/asset-references', { query, signal }),
  counts: (query: Paging, signal?: Signal) => api.get('/inventory/counts', { query, signal }),
  count: (body: StockCountInput) => api.post('/inventory/counts', { body }),
  adjustments: (query: DecisionQuery, signal?: Signal) =>
    api.get('/inventory/adjustments', { query, signal }),
  adjustment: (adjustmentId: string, signal?: Signal) =>
    api.get('/inventory/adjustments/{adjustmentId}', { path: { adjustmentId }, signal }),
  adjust: (body: StockAdjustmentInput) => api.post('/inventory/adjustments', { body }),
  decideAdjustment: (adjustmentId: string, body: FinanceDecision) =>
    api.post('/inventory/adjustments/{adjustmentId}/decision', { path: { adjustmentId }, body }),
};

const requisition = (requisitionId: string) => ({ path: { requisitionId } });
const asked = (requestId: string) => ({ path: { requestId } });
const order = (orderId: string) => ({ path: { orderId } });
const invoice = (invoiceId: string) => ({ path: { invoiceId } });
const supplier = (supplierId: string) => ({ path: { supplierId } });

/** From the first request to the money for the supplier. */
export const procurementService = {
  requisitions: (query: RequisitionQuery, signal?: Signal) =>
    api.get('/procurement/requisitions', { query, signal }),
  requisition: (id: string, signal?: Signal) =>
    api.get('/procurement/requisitions/{requisitionId}', { ...requisition(id), signal }),
  addRequisition: (body: RequisitionInput) => api.post('/procurement/requisitions', { body }),
  changeRequisition: (id: string, body: RequisitionUpdate) =>
    api.put('/procurement/requisitions/{requisitionId}', { ...requisition(id), body }),
  submitRequisition: (id: string, body: FinanceCommand) =>
    api.post('/procurement/requisitions/{requisitionId}/submission', { ...requisition(id), body }),
  decideRequisition: (id: string, body: FinanceDecision) =>
    api.post('/procurement/requisitions/{requisitionId}/decision', { ...requisition(id), body }),
  cancelRequisition: (id: string, body: FinanceReasonCommand) =>
    api.post('/procurement/requisitions/{requisitionId}/cancellation', {
      ...requisition(id),
      body,
    }),

  quotationRequests: (query: QuotationQuery, signal?: Signal) =>
    api.get('/procurement/quotation-requests', { query, signal }),
  quotationRequest: (id: string, signal?: Signal) =>
    api.get('/procurement/quotation-requests/{requestId}', { ...asked(id), signal }),
  askQuotations: (body: QuotationRequestInput) =>
    api.post('/procurement/quotation-requests', { body }),
  addQuotation: (id: string, body: QuotationInput) =>
    api.post('/procurement/quotation-requests/{requestId}/quotations', { ...asked(id), body }),
  selectQuotation: (id: string, body: QuotationSelectionInput) =>
    api.post('/procurement/quotation-requests/{requestId}/selection', { ...asked(id), body }),
  decideQuotation: (id: string, body: FinanceDecision) =>
    api.post('/procurement/quotation-requests/{requestId}/decision', { ...asked(id), body }),
  cancelQuotation: (id: string, body: FinanceReasonCommand) =>
    api.post('/procurement/quotation-requests/{requestId}/cancellation', { ...asked(id), body }),

  orders: (query: OrderQuery, signal?: Signal) => api.get('/procurement/orders', { query, signal }),
  order: (id: string, signal?: Signal) =>
    api.get('/procurement/orders/{orderId}', { ...order(id), signal }),
  addOrder: (body: PurchaseOrderInput) => api.post('/procurement/orders', { body }),
  submitOrder: (id: string, body: FinanceCommand) =>
    api.post('/procurement/orders/{orderId}/submission', { ...order(id), body }),
  decideOrder: (id: string, body: FinanceDecision) =>
    api.post('/procurement/orders/{orderId}/decision', { ...order(id), body }),
  sendOrder: (id: string, body: FinanceCommand) =>
    api.post('/procurement/orders/{orderId}/dispatch', { ...order(id), body }),
  cancelOrder: (id: string, body: OrderCancellation) =>
    api.post('/procurement/orders/{orderId}/cancellation', { ...order(id), body }),

  deliveries: (query: DeliveryQuery, signal?: Signal) =>
    api.get('/procurement/deliveries', { query, signal }),
  receive: (body: DeliveryInput) => api.post('/procurement/deliveries', { body }),
  returns: (query: DecisionQuery, signal?: Signal) =>
    api.get('/procurement/returns', { query, signal }),
  sendBack: (body: PurchaseReturnInput) => api.post('/procurement/returns', { body }),
  decideReturn: (returnId: string, body: FinanceDecision) =>
    api.post('/procurement/returns/{returnId}/decision', { path: { returnId }, body }),

  invoices: (query: SupplierInvoiceQuery, signal?: Signal) =>
    api.get('/procurement/invoices', { query, signal }),
  invoice: (id: string, signal?: Signal) =>
    api.get('/procurement/invoices/{invoiceId}', { ...invoice(id), signal }),
  addInvoice: (body: SupplierInvoiceInput) => api.post('/procurement/invoices', { body }),
  decideInvoice: (id: string, body: SupplierInvoiceDecision) =>
    api.post('/procurement/invoices/{invoiceId}/decision', { ...invoice(id), body }),
  pay: (id: string, body: SupplierPaymentInput) =>
    api.post('/procurement/invoices/{invoiceId}/payments', { ...invoice(id), body }),
  adjustPayable: (body: PayableAdjustmentInput) =>
    api.post('/procurement/payable-adjustments', { body }),
  decidePayable: (adjustmentId: string, body: FinanceDecision) =>
    api.post('/procurement/payable-adjustments/{adjustmentId}/decision', {
      path: { adjustmentId },
      body,
    }),

  suppliers: (query: SupplierQuery, signal?: Signal) =>
    api.get('/procurement/suppliers', { query, signal }),
  supplier: (id: string, signal?: Signal) =>
    api.get('/procurement/suppliers/{supplierId}', { ...supplier(id), signal }),
  addSupplier: (body: SupplierInput) => api.post('/procurement/suppliers', { body }),
  changeSupplier: (id: string, body: SupplierUpdate) =>
    api.put('/procurement/suppliers/{supplierId}', { ...supplier(id), body }),
  changePaymentInfo: (id: string, body: SupplierPaymentInfoInput) =>
    api.put('/procurement/suppliers/{supplierId}/payment-information', { ...supplier(id), body }),
  report: (query: SpanQuery, signal?: Signal) => api.get('/procurement/report', { query, signal }),
};

const sale = (saleId: string) => ({ path: { saleId } });

/** The counter of the school shop. */
export const storeService = {
  catalog: (query: { locationId?: string }, signal?: Signal) =>
    api.get('/store/catalog', { query, signal }),
  students: (q: string, signal?: Signal) => api.get('/store/students', { query: { q }, signal }),
  sales: (query: SaleQuery, signal?: Signal) => api.get('/store/sales', { query, signal }),
  sale: (id: string, signal?: Signal) => api.get('/store/sales/{saleId}', { ...sale(id), signal }),
  sell: (body: SaleInput) => api.post('/store/sales', { body }),
  answerPayment: (id: string, body: SalePaymentAnswer) =>
    api.post('/store/sales/{saleId}/payment', { ...sale(id), body }),
  cancelSale: (id: string, body: FinanceCommand) =>
    api.post('/store/sales/{saleId}/cancellation', { ...sale(id), body }),
  takeBack: (id: string, body: SaleReturnInput) =>
    api.post('/store/sales/{saleId}/returns', { ...sale(id), body }),
  returns: (query: DecisionQuery, signal?: Signal) => api.get('/store/returns', { query, signal }),
  decideReturn: (returnId: string, body: FinanceDecision) =>
    api.post('/store/returns/{returnId}/decision', { path: { returnId }, body }),
  report: (query: SpanQuery, signal?: Signal) => api.get('/store/report', { query, signal }),
};
