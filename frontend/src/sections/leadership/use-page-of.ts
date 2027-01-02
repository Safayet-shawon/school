'use client';

import type { ApprovalCentreItem, LeadershipMeasure } from '@/api/types';
import { navItemsFor, type NavKey } from '@/platform/navigation/nav-items';
import { workspacesFor } from '@/platform/navigation/workspaces';
import { useWorkspace } from '@/platform/workspace-context';

/**
 * Finds the page where something is worked on, in this workspace first. A page that is not in the
 * person's own menu is not offered, so no link here ends at a refusal.
 */
export function usePageOf() {
  const { workspace, session, institution } = useWorkspace();
  return (key: NavKey, path?: string, filter = '') => {
    for (const place of [workspace, ...workspacesFor(session, institution)]) {
      const item = navItemsFor(place, session, institution).find((entry) => entry.key === key);
      if (item) return `${path ? `/${place.slug}${path}` : item.href}${filter}`;
    }
    return undefined;
  };
}

/** Where the records of one request are. */
export function useRecordPage() {
  const pageOf = usePageOf();
  return ({ kind, id, parentId }: Pick<ApprovalCentreItem, 'kind' | 'id' | 'parentId'>) => {
    switch (kind) {
      case 'general':
        return pageOf('approvals');
      case 'marks_register':
        return pageOf('exam_approvals', `/examinations/marks/${id}`);
      case 'mark_adjustment':
        return pageOf('exam_approvals', `/examinations/marks/${parentId}`);
      case 'result_correction':
        return pageOf('exam_corrections');
      case 'incident_correction':
        return pageOf('discipline', `/discipline/${parentId}`);
      case 'attendance_correction':
        return pageOf('corrections');
      case 'requisition':
        return pageOf('inventory_approvals', `/purchasing/requisitions/${id}`);
      case 'quotation':
        return pageOf('inventory_approvals', `/purchasing/quotations/${id}`);
      case 'order':
        return pageOf('inventory_approvals', `/purchasing/orders/${id}`);
      case 'supplier_invoice':
        return pageOf('inventory_approvals', `/purchasing/invoices/${id}`);
      case 'payable_adjustment':
        return pageOf('inventory_approvals', `/purchasing/invoices/${parentId}`);
      case 'purchase_return':
        return pageOf('inventory_approvals', '/purchasing/returns');
      case 'stock_adjustment':
        return pageOf('inventory_approvals', `/purchasing/adjustments/${id}`);
      case 'sale_return':
        return pageOf('inventory_approvals', `/purchasing/sales/${parentId}`);
      case 'concession':
      case 'refund':
        return pageOf('finance_approvals');
      case 'payroll':
        return pageOf('payroll_approvals', `/payroll/${id}`);
      case 'staff_leave':
        return pageOf('hr_leave');
      case 'staff_correction':
        return pageOf('hr_corrections');
      case 'asset_disposal':
        return pageOf('asset_register', `/assets/register/${parentId}`);
      case 'notice':
        return pageOf('communications', `/communications/${id}`);
    }
  };
}

const workPages: Partial<Record<LeadershipMeasure, readonly [NavKey, string?]>> = {
  registers_missing: ['registers'],
  marks_unfinished: ['exam_approvals'],
  open_cases: ['discipline'],
  clearance_reviews: ['discipline_clearance'],
  overdue: ['finance_dues'],
  low_stock: ['stock_items'],
  orders_late: ['purchase_orders'],
  invoices_to_match: ['supplier_invoices'],
  staff_absent: ['hr_attendance'],
  assets_in_use: ['asset_register', '?status=in_use'],
  assets_missing: ['asset_register', '?status=missing'],
  assets_damaged: ['asset_register', '?status=damaged'],
  reports_published: ['ai_reports'],
};

/** The page to act on a figure, when this person has one. */
export function useWorkPage() {
  const pageOf = usePageOf();
  return (key: LeadershipMeasure) => {
    const [page, filter] = workPages[key] ?? [];
    return page && pageOf(page, undefined, filter);
  };
}
