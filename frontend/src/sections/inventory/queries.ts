'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  procurementService as procurement,
  stockService as stock,
  storeService as shop,
} from '@/api/services/inventory';
import { useQueryKeys } from '@/platform/workspace-context';

export const useInventoryKeys = () => useQueryKeys().admin.inventory;

/** One hook for every list. The old answer stays in sight while the next one is loading. */
const list =
  <Query extends object, Rows>(
    name: string,
    read: (query: Query, signal?: AbortSignal) => Promise<Rows>,
  ) =>
  (query: Query, enabled = true) =>
    useQuery({
      queryKey: useInventoryKeys().list(name, query),
      queryFn: ({ signal }) => read(query, signal),
      placeholderData: keepPreviousData,
      enabled,
    });

/** The same for one record. It never shows another record while it is loading. */
const single =
  <Row>(name: string, read: (id: string, signal?: AbortSignal) => Promise<Row>) =>
  (id: string) =>
    useQuery({
      queryKey: useInventoryKeys().one(name, id),
      queryFn: ({ signal }) => read(id, signal),
    });

/** And for an answer without any choice. */
const whole =
  <Row>(name: string, read: (signal?: AbortSignal) => Promise<Row>) =>
  (enabled = true) =>
    useQuery({
      queryKey: useInventoryKeys().list(name, {}),
      queryFn: ({ signal }) => read(signal),
      enabled,
    });

export const useStockOverview = whole('overview', stock.overview);
export const useInventoryApprovals = whole('approvals', stock.approvals);
export const useStockReport = whole('stock-report', stock.report);
export const useStockSetup = whole('setup', stock.setup);
export const useStockItems = list('items', stock.items);
export const useStockItem = single('items', stock.item);
export const useMovements = list('movements', stock.movements);
export const useIssues = list('issues', stock.issues);
export const useMoves = list('moves', stock.moves);
export const useAssets = list('assets', stock.assets);
export const useCounts = list('counts', stock.counts);
export const useAdjustments = list('adjustments', stock.adjustments);
export const useAdjustment = single('adjustments', stock.adjustment);

export const useRequisitions = list('requisitions', procurement.requisitions);
export const useRequisition = single('requisitions', procurement.requisition);
export const useQuotationRequests = list('quotations', procurement.quotationRequests);
export const useQuotationRequest = single('quotations', procurement.quotationRequest);
export const useOrders = list('orders', procurement.orders);
export const useOrder = single('orders', procurement.order);
export const useDeliveries = list('deliveries', procurement.deliveries);
export const usePurchaseReturns = list('purchase-returns', procurement.returns);
export const useSupplierInvoices = list('invoices', procurement.invoices);
export const useSupplierInvoice = single('invoices', procurement.invoice);
export const useSuppliers = list('suppliers', procurement.suppliers);
export const useSupplier = single('suppliers', procurement.supplier);
export const useSpendingReport = list('spending', procurement.report);

export const useCatalog = list('catalog', shop.catalog);
export const useSales = list('sales', shop.sales);
export const useSale = single('sales', shop.sale);
export const useSaleReturns = list('sale-returns', shop.returns);
export const useStoreReport = list('store-report', shop.report);

/** Two letters at least, so that nobody pages through all the students of the school. */
export function useStoreStudents(q: string) {
  const keys = useInventoryKeys();
  return useQuery({
    queryKey: keys.list('students', { q }),
    queryFn: ({ signal }) => shop.students(q, signal),
    enabled: q.length >= 2,
  });
}
