import type { PlatformPermission } from '@/api/types';

/** Every platform permission, in the order in which they are shown. */
export const platformPermissions = [
  'platform.institutions.view',
  'platform.institutions.manage',
  'platform.lifecycle.approve',
  'platform.requests.review',
  'platform.billing.view',
  'platform.billing.manage',
  'platform.support.view',
  'platform.support.manage',
  'platform.operations.view',
  'platform.operations.manage',
  'platform.operators.view',
  'platform.operators.manage',
  'platform.audit.view',
] as const satisfies readonly PlatformPermission[];

/** To change something, a person has to be able to see it. */
const needs: Partial<Record<PlatformPermission, PlatformPermission>> = {
  'platform.institutions.manage': 'platform.institutions.view',
  'platform.lifecycle.approve': 'platform.institutions.view',
  'platform.requests.review': 'platform.institutions.view',
  'platform.billing.manage': 'platform.billing.view',
  'platform.support.manage': 'platform.support.view',
  'platform.operations.manage': 'platform.operations.view',
  'platform.operators.manage': 'platform.operators.view',
};

export const lacksView = (permissions: readonly PlatformPermission[]) =>
  permissions.some((item) => needs[item] && !permissions.includes(needs[item]));

export interface Reach {
  permissions: readonly PlatformPermission[];
  /** Null means every institution. */
  tenantIds: readonly string[] | null;
}

export const reachesTenant = ({ tenantIds }: Pick<Reach, 'tenantIds'>, id: string) =>
  tenantIds === null || tenantIds.includes(id);

/** Nobody can give, or take from somebody, more than they hold themselves. */
export const coversReach = (own: Reach, other: Reach) =>
  other.permissions.every((item) => own.permissions.includes(item)) &&
  (own.tenantIds === null ||
    (other.tenantIds !== null && other.tenantIds.every((id) => own.tenantIds!.includes(id))));
