import type { PlatformTenantState } from '@/api/types';

/** Nothing here removes an institution. The furthest it can go is an archive that opens again. */
const steps: Record<PlatformTenantState, readonly PlatformTenantState[]> = {
  trial: ['active', 'suspended', 'archived'],
  active: ['suspended'],
  suspended: ['active', 'archived'],
  archived: ['suspended'],
};

export const nextStates = (state: PlatformTenantState) => steps[state];

/** Whether the people of an institution can work in it. */
export const isOpen = (state: PlatformTenantState) => state === 'trial' || state === 'active';
