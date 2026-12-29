import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  IssueQuery,
  MovementQuery,
  OrderQuery,
  QuotationQuery,
  RequisitionQuery,
  SaleQuery,
  StockItemQuery,
  SupplierInvoiceQuery,
  SupplierQuery,
} from '@/api/services/inventory';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for the pages about goods. The names are the ones in `queries.ts`. */
export function inventoryReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.inventory;
  const list = (name: string, query: object, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.list(name, query),
    queryFn,
  });
  const one = (name: string, id: string, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.one(name, id),
    queryFn,
  });
  return {
    overview: list('overview', {}, () => serverGet('/inventory/overview')),
    approvals: list('approvals', {}, () => serverGet('/inventory/approvals')),
    setup: list('setup', {}, () => serverGet('/inventory/setup')),
    stockReport: list('stock-report', {}, () => serverGet('/inventory/report')),
    catalog: list('catalog', {}, () => serverGet('/store/catalog')),
    items: (query: StockItemQuery) =>
      list('items', query, () => serverGet('/inventory/items', { query })),
    item: (itemId: string) =>
      one('items', itemId, () => serverGet('/inventory/items/{itemId}', { path: { itemId } })),
    movements: (query: MovementQuery) =>
      list('movements', query, () => serverGet('/inventory/movements', { query })),
    issues: (query: IssueQuery) =>
      list('issues', query, () => serverGet('/inventory/issues', { query })),
    adjustment: (adjustmentId: string) =>
      one('adjustments', adjustmentId, () =>
        serverGet('/inventory/adjustments/{adjustmentId}', { path: { adjustmentId } }),
      ),
    requisitions: (query: RequisitionQuery) =>
      list('requisitions', query, () => serverGet('/procurement/requisitions', { query })),
    requisition: (requisitionId: string) =>
      one('requisitions', requisitionId, () =>
        serverGet('/procurement/requisitions/{requisitionId}', { path: { requisitionId } }),
      ),
    quotations: (query: QuotationQuery) =>
      list('quotations', query, () => serverGet('/procurement/quotation-requests', { query })),
    quotation: (requestId: string) =>
      one('quotations', requestId, () =>
        serverGet('/procurement/quotation-requests/{requestId}', { path: { requestId } }),
      ),
    orders: (query: OrderQuery) =>
      list('orders', query, () => serverGet('/procurement/orders', { query })),
    order: (orderId: string) =>
      one('orders', orderId, () =>
        serverGet('/procurement/orders/{orderId}', { path: { orderId } }),
      ),
    invoices: (query: SupplierInvoiceQuery) =>
      list('invoices', query, () => serverGet('/procurement/invoices', { query })),
    invoice: (invoiceId: string) =>
      one('invoices', invoiceId, () =>
        serverGet('/procurement/invoices/{invoiceId}', { path: { invoiceId } }),
      ),
    suppliers: (query: SupplierQuery) =>
      list('suppliers', query, () => serverGet('/procurement/suppliers', { query })),
    supplier: (supplierId: string) =>
      one('suppliers', supplierId, () =>
        serverGet('/procurement/suppliers/{supplierId}', { path: { supplierId } }),
      ),
    sales: (query: SaleQuery) => list('sales', query, () => serverGet('/store/sales', { query })),
    sale: (saleId: string) =>
      one('sales', saleId, () => serverGet('/store/sales/{saleId}', { path: { saleId } })),
  };
}
