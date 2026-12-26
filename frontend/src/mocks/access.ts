import type { Grant, Membership, Permission, RoleAssignment, RoleId } from '@/api/types';

/**
 * Stands in for the backend's access rules, which own these decisions. Screens
 * never read this file: they only see the grants that arrive with the session.
 */
const everything: readonly Permission[] = [
  'dashboard.view',
  'attendance.view',
  'attendance.export',
  'approvals.view',
  'approvals.decide',
  'cover.assign',
  'notices.view',
  'notices.publish',
  'settings.view',
  'settings.manage',
  'academics.view',
  'academics.manage',
  'members.view',
  'members.manage',
  'access.delegate',
];

export const roleTemplates: Record<RoleId, readonly Permission[]> = {
  school_admin: everything,
  delegated_admin: ['notices.view'],
  principal: everything,
  assistant_head: [
    'attendance.view',
    'attendance.export',
    'academics.view',
    'members.view',
    'notices.view',
  ],
  class_teacher: ['attendance.view', 'academics.view', 'members.view', 'notices.view'],
  subject_teacher: ['academics.view', 'notices.view'],
  exam_controller: ['notices.view'],
  student: ['notices.view'],
  guardian: ['notices.view'],
  finance: ['notices.view'],
  inventory: ['notices.view'],
  hr: ['notices.view'],
  campus_services: ['notices.view'],
};

/** An institution can change what a role means without touching any other institution. */
const institutionPolicies: Record<string, Partial<Record<RoleId, readonly Permission[]>>> = {
  meghna: { exam_controller: ['notices.view', 'attendance.view'] },
};

/** Handing on the right to delegate would let access spread without anyone noticing. */
const neverDelegated: readonly Permission[] = ['access.delegate', 'members.manage'];

/** Who may read a notice depends on its audience, not on a shift or a section. */
const alwaysInstitutionWide: readonly Permission[] = ['notices.view'];

export function activeAssignments(assignments: readonly RoleAssignment[], today: string) {
  return assignments.filter(({ delegation }) => !delegation || delegation.endsOn >= today);
}

/** Adds up a person's roles. `holds` answers what the person who delegated may do now. */
export function resolveGrants(
  slug: string,
  assignments: readonly RoleAssignment[],
  holds: (userId: string, permission: Permission) => boolean,
): Grant[] {
  const grants = new Map<string, Grant>();
  for (const { role, scope, delegation } of assignments) {
    const base = institutionPolicies[slug]?.[role] ?? roleTemplates[role];
    const extra = (role === 'delegated_admin' && delegation ? delegation.permissions : []).filter(
      (permission) =>
        !neverDelegated.includes(permission) && holds(delegation!.grantedBy, permission),
    );
    for (const permission of [...base, ...extra]) {
      const reach = alwaysInstitutionWide.includes(permission)
        ? ({ kind: 'institution' } as const)
        : scope;
      grants.set(`${permission} ${JSON.stringify(reach)}`, { permission, scope: reach });
    }
  }
  return [...grants.values()];
}

const audienceOf = (role: RoleId): Membership['audiences'][number] =>
  role === 'student' ? 'students' : role === 'guardian' ? 'guardians' : 'staff';

export const audiencesOf = (assignments: readonly RoleAssignment[]): Membership['audiences'] => [
  ...new Set(assignments.map(({ role }) => audienceOf(role))),
];
