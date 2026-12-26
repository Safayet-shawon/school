import type { Permission, RoleId } from '@/api/types';

/** Permissions in the order and groups people think in. */
export const permissionGroups = {
  overview: ['dashboard.view', 'attendance.view', 'attendance.export'],
  requests: ['approvals.view', 'approvals.decide', 'cover.assign'],
  notices: ['notices.view', 'notices.publish'],
  school: [
    'settings.view',
    'settings.manage',
    'academics.view',
    'academics.manage',
    'calendar.view',
    'calendar.manage',
    'policies.view',
    'policies.manage',
  ],
  people: ['members.view', 'members.manage', 'access.delegate'],
  records: ['imports.manage', 'audit.view'],
} as const satisfies Record<string, readonly Permission[]>;

export type PermissionGroup = keyof typeof permissionGroups;
export const permissionGroupNames = Object.keys(permissionGroups) as PermissionGroup[];
export const allPermissions: readonly Permission[] = Object.values(permissionGroups).flat();

/** Given by admission, which comes in a later phase. */
const byAdmission: readonly RoleId[] = ['student', 'guardian'];
export const staffRoles = [
  'school_admin',
  'principal',
  'delegated_admin',
  'assistant_head',
  'class_teacher',
  'subject_teacher',
  'exam_controller',
  'finance',
  'inventory',
  'hr',
  'campus_services',
  'general_staff',
] as const satisfies readonly RoleId[];
export const allRoles: readonly RoleId[] = [...staffRoles, ...byAdmission];
