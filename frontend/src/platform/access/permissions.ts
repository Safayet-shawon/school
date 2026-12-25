import type { RoleId } from '@/api/types';

export const permissions = [
  'dashboard.view',
  'attendance.view',
  'attendance.export',
  'approvals.view',
  'approvals.decide',
  'notices.view',
  'notices.publish',
  'cover.assign',
] as const;

export type Permission = (typeof permissions)[number];

/**
 * What each role sees in the interface. This hides controls people cannot use;
 * it is not security. The backend must authorise every request on its own.
 */
export const rolePermissions: Record<RoleId, readonly Permission[]> = {
  school_admin: permissions,
  principal: permissions,
  teacher: ['notices.view'],
  exam_controller: ['notices.view'],
  student: ['notices.view'],
  guardian: ['notices.view'],
  finance: ['notices.view'],
  inventory: ['notices.view'],
  hr: ['notices.view'],
  campus_services: ['notices.view'],
  platform_admin: ['notices.view'],
};

export function can(role: RoleId, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}
