import type { AssetAction, AssetCondition, AssetStatus, Permission } from '@/api/types';

/** Everything the state of an asset follows from. No screen and no request sets the state itself. */
export interface AssetFacts {
  disposed: boolean;
  missing: boolean;
  condition: AssetCondition;
  /** Somebody, or a department, has it. */
  held: boolean;
  /** Work on it has started and is not finished. */
  inWork: boolean;
  /** A request to dispose of it waits for a decision or for being carried out. */
  leaving: boolean;
}

export function statusOf(facts: AssetFacts): AssetStatus {
  if (facts.disposed) return 'disposed';
  if (facts.missing) return 'missing';
  if (facts.inWork) return 'maintenance';
  if (facts.condition === 'damaged') return 'damaged';
  return facts.held ? 'in_use' : 'available';
}

/** What each step needs. Seeing costs is asked separately, because few people need it. */
export const actionPermission: Record<AssetAction, Permission> = {
  edit: 'assets.manage',
  correct_cost: 'assets.manage',
  add_document: 'assets.manage',
  assign: 'assets.assign',
  return: 'assets.assign',
  transfer: 'assets.assign',
  report_incident: 'assets.manage',
  recover: 'assets.manage',
  plan_maintenance: 'assets.maintain',
  request_disposal: 'assets.request_disposal',
};

/**
 * Why a step is not possible now, or null. The pages use it to offer only what would work, and the
 * API asks the same question again for every request.
 */
export function refusalOf(action: AssetAction, facts: AssetFacts): string | null {
  // An asset that left the school keeps its history exactly as it was on that day.
  if (facts.disposed) return 'disposed';
  switch (action) {
    case 'edit':
    case 'correct_cost':
    case 'add_document':
      return null;
    case 'recover':
      return facts.missing ? null : 'not_missing';
    case 'request_disposal':
      if (facts.leaving) return 'disposal_open';
      if (facts.held) return 'still_assigned';
      return facts.inWork ? 'in_maintenance' : null;
    case 'plan_maintenance':
      if (facts.missing) return 'missing';
      return facts.leaving ? 'disposal_open' : null;
    case 'report_incident':
      if (facts.missing) return 'missing';
      return facts.leaving ? 'disposal_open' : null;
    case 'return':
      if (!facts.held) return 'not_assigned';
      return facts.missing ? 'missing' : null;
    case 'assign':
    case 'transfer':
      if (facts.missing) return 'missing';
      if (facts.leaving) return 'disposal_open';
      if (facts.inWork) return 'in_maintenance';
      if (action === 'transfer') return null;
      if (facts.held) return 'already_assigned';
      return facts.condition === 'damaged' ? 'damaged' : null;
  }
}

/** Letters, digits and dashes, so that every label can also carry the tag as a barcode. */
export const tagPattern = /^[A-Z0-9](?:[A-Z0-9-]{0,28}[A-Z0-9])?$/;
export const tagOf = (text: string) => text.trim().toUpperCase();
export const nextTag = (prefix: string, count: number) =>
  `${prefix}-${String(count).padStart(5, '0')}`;
