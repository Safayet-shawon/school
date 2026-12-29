'use client';

import type { InventoryApproval } from '@/api/types';
import { useWorkspace } from '@/platform/workspace-context';

export type Place =
  | 'items'
  | 'movements'
  | 'adjustments'
  | 'requisitions'
  | 'quotations'
  | 'orders'
  | 'deliveries'
  | 'invoices'
  | 'suppliers'
  | 'sales'
  | 'returns'
  | 'reports';

/** Which of these pages each workspace has. The same page stands at another address in each. */
const homes: Partial<Record<string, { base: string; places: Partial<Record<Place, string>> }>> = {
  inventory: {
    base: '/inventory',
    places: {
      items: '/items',
      movements: '/movements',
      adjustments: '/adjustments',
      requisitions: '/requisitions',
      quotations: '/quotations',
      orders: '/orders',
      deliveries: '/deliveries',
      returns: '/deliveries?tab=returns',
      invoices: '/invoices',
      suppliers: '/suppliers',
      sales: '/sales',
      reports: '/reports',
    },
  },
  finance: {
    base: '/finance/payables',
    places: { invoices: '', orders: '/orders', suppliers: '/suppliers', reports: '/reports' },
  },
};
const deciding = (base: string) => ({
  base,
  places: {
    adjustments: '/adjustments',
    requisitions: '/requisitions',
    quotations: '/quotations',
    orders: '/orders',
    invoices: '/invoices',
    suppliers: '/suppliers',
    sales: '/sales',
    returns: '/returns',
    reports: '/reports',
  } satisfies Partial<Record<Place, string>>,
});
homes.admin = deciding('/admin/purchasing');
homes.leadership = deciding('/leadership/purchasing');

/** The address of a page or a record in the workspace somebody is in, or nothing. */
export function usePaths() {
  const home = homes[useWorkspace().workspace.slug];
  return (place: Place, id?: string) => {
    const path = home?.places[place];
    if (!home || path === undefined) return null;
    return `${home.base}${path}${id ? `/${id}` : ''}`;
  };
}

/** Lists an office works from. Whoever only decides comes back to what waits instead. */
export function useBack(place: Place) {
  const { slug } = useWorkspace().workspace;
  const path = usePaths();
  const decides = slug === 'admin' || slug === 'leadership';
  return decides && place !== 'suppliers' ? `/${slug}/purchasing` : (path(place) ?? `/${slug}`);
}

export function useApprovalPath() {
  const path = usePaths();
  return ({ kind, id, parentId }: InventoryApproval) =>
    ({
      requisition: () => path('requisitions', id),
      quotation: () => path('quotations', id),
      order: () => path('orders', id),
      supplier_invoice: () => path('invoices', id),
      stock_adjustment: () => path('adjustments', id),
      purchase_return: () => path('returns'),
      payable_adjustment: () => path('invoices', parentId!),
      sale_return: () => path('sales', parentId!),
    })[kind]();
}
