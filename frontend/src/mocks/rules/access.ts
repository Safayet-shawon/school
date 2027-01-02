import type { AccessRefusal, AccessRequest, Permission, RoleId, Scope, Session } from '@/api/types';
import {
  coversScope,
  narrowPermissions,
  neverDelegated,
  scopeKindsOf,
} from '@/platform/access/scopes';
import { isCalendarDay } from '@/shared/calendar-day';
import { alwaysInstitutionWide, familyRoles, roleFits, roleTemplates } from '../access';
import { roleIsOpen } from '../data/modules';
import { assignmentsInForce, ownScopes, usableAssignments } from '../data/sessions';
import type { AssignmentRow, Dataset } from '../data/types';

/** Given by enrollment and by the verification of a guardian, never by hand. */
export const notAssignable: readonly RoleId[] = familyRoles;

export const permissionsOfRole = (data: Dataset, role: RoleId): readonly Permission[] =>
  data.roleOverrides[role] ?? roleTemplates[role];

const reachOf = (permission: Permission, scope: Scope): Scope =>
  alwaysInstitutionWide.includes(permission) ? { kind: 'institution' } : scope;

function scopeExists(data: Dataset, role: RoleId, scope: Scope): boolean {
  if (!scopeKindsOf(role).includes(scope.kind)) return false;
  const has = (rows: readonly { id: string }[], ids: readonly string[]) =>
    ids.length > 0 && ids.every((id) => rows.some((row) => row.id === id));
  switch (scope.kind) {
    case 'institution':
      return true;
    case 'campus':
      return has(data.campuses, [scope.campusId]);
    case 'shift':
      return has(data.shifts, [scope.shift]);
    case 'year':
      return has(data.years, [scope.yearId]);
    case 'classes':
      return has(data.classes, scope.classIds);
    case 'sections':
      return has(data.sections, scope.sectionIds);
    case 'subject':
      return has(data.subjects, [scope.subjectId]) && has(data.sections, scope.sectionIds);
  }
}

const same = (a: Scope, b: Scope) => JSON.stringify(a) === JSON.stringify(b);

/** What an assignment would pass on, before anyone asks whether it may be. */
export const wantedPermissions = (data: Dataset, request: AccessRequest): Permission[] => [
  ...new Set([
    ...permissionsOfRole(data, request.role),
    ...(request.role === 'delegated_admin' ? (request.permissions ?? []) : []),
  ]),
];

/**
 * Every reason an assignment must be refused. The heart of it: each permission
 * is compared with the giver's own scopes for that same permission, so holding
 * something for one shift never lets anyone hand it out for the whole school.
 * Rights that were only delegated to the giver do not count as their own.
 */
export function refusalsFor(
  data: Dataset,
  session: Session,
  request: AccessRequest,
  today: string,
): AccessRefusal[] {
  const refusals: AccessRefusal[] = [];
  const giver = session.user.id;
  const member = data.members.find((row) => row.id === request.memberId);
  if (!member) return refusals;
  if (member.userId === giver) refusals.push({ code: 'self' });
  if (member.status === 'suspended') refusals.push({ code: 'member_inactive' });
  if (notAssignable.includes(request.role) || !Object.hasOwn(roleTemplates, request.role)) {
    return [...refusals, { code: 'role_not_assignable' }];
  }
  // Everything that can be given is a staff role, a delegation included.
  if (!roleFits(member.category, request.role)) {
    return [...refusals, { code: 'account_not_eligible' }];
  }
  if (!scopeExists(data, request.role, request.scope)) {
    return [...refusals, { code: 'unknown_scope' }];
  }
  if (!coversScope(ownScopes(data, giver, 'access.delegate'), request.scope, data.sections)) {
    refusals.push({ code: 'scope_too_wide', permission: 'access.delegate' });
  }

  const delegated = request.role === 'delegated_admin';
  if (delegated) {
    const { endsOn, permissions = [] } = request;
    const limit = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
    if (!isCalendarDay(endsOn) || endsOn < today || endsOn > limit) {
      refusals.push({ code: 'end_date' });
    }
    if (permissions.length === 0) refusals.push({ code: 'nothing_chosen' });
  }

  for (const permission of wantedPermissions(data, request)) {
    const asked = delegated && request.permissions?.includes(permission);
    if (asked && neverDelegated.includes(permission)) {
      refusals.push({ code: 'never_delegated', permission });
      continue;
    }
    if (
      asked &&
      request.scope.kind !== 'institution' &&
      !narrowPermissions.includes(permission) &&
      !alwaysInstitutionWide.includes(permission)
    ) {
      refusals.push({ code: 'whole_school_only', permission });
      continue;
    }
    const own = ownScopes(data, giver, permission);
    if (own.length === 0) refusals.push({ code: 'not_held', permission });
    else if (!coversScope(own, reachOf(permission, request.scope), data.sections)) {
      refusals.push({ code: 'scope_too_wide', permission });
    }
  }

  const twin = assignmentsInForce(data, member.id, today).some(
    (item) => item.role === request.role && same(item.scope, request.scope),
  );
  if (twin) refusals.push({ code: 'already_held' });
  return refusals;
}

/** These show an attempt to go beyond one's own access. The rest are mistakes in the form. */
export const escalations = new Set<AccessRefusal['code']>([
  'self',
  'not_held',
  'scope_too_wide',
  'never_delegated',
  'role_not_assignable',
  'account_not_eligible',
]);

/** Such a request has no meaning at all, so a preview has nothing to show for it. */
export const withoutGrants = new Set<AccessRefusal['code']>([
  'role_not_assignable',
  'account_not_eligible',
  'unknown_scope',
]);

/** Someone may act on an account or a role only if they hold everything it holds. */
export function outranks(
  data: Dataset,
  giver: string,
  assignments: readonly Pick<AssignmentRow, 'role' | 'scope' | 'delegation'>[],
) {
  return assignments.every(({ role, scope, delegation }) =>
    [...permissionsOfRole(data, role), ...(delegation?.permissions ?? [])].every((permission) =>
      coversScope(ownScopes(data, giver, permission), reachOf(permission, scope), data.sections),
    ),
  );
}

/** The school must always keep someone who can manage accounts and hand out access. */
export function leavesNobody(
  data: Dataset,
  without: { memberId?: string; assignmentId?: string },
): boolean {
  return !data.members.some((member) => {
    if (member.status !== 'active' || member.id === without.memberId) return false;
    const held = usableAssignments(data, member).filter(
      (item) =>
        !item.delegation &&
        roleIsOpen(data, item.role) &&
        item.id !== without.assignmentId &&
        item.scope.kind === 'institution',
    );
    return (['members.manage', 'access.delegate'] as const).every((permission) =>
      held.some((item) => permissionsOfRole(data, item.role).includes(permission)),
    );
  });
}
