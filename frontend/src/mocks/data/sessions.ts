import type { Institution, Membership, RoleAssignment, Scope, Session } from '@/api/types';
import { inModules } from '@/platform/access/modules';
import { coversScope } from '@/platform/access/scopes';
import { activeAssignments, audiencesOf, resolveGrants, roleFits, type Holds } from '../access';
import { institutions } from '../fixtures/institutions';
import { accessOf, operators } from '../platform/seed';
import { openModules, roleIsOpen } from './modules';
import { titleOf } from './students';
import type { AssignmentRow, Dataset, MemberRow } from './types';

/** The public record of a school, with the settings its administrators have saved. */
export function institutionIn(data: Dataset): Institution {
  const base = institutions.find((item) => item.slug === data.institution)!;
  const { profile, theme, preferences, enabledWorkspaces } = data.settings;
  return {
    ...base,
    name: profile.name,
    shortName: profile.shortName,
    address: profile.address,
    theme,
    enabledWorkspaces,
    defaultLanguage: preferences.defaultLanguage,
    timeZone: preferences.timeZone,
    weekStartsOn: preferences.weekStartsOn,
    weekend: preferences.weekend,
  };
}

const institutionId = (slug: string) => institutions.find((item) => item.slug === slug)!.id;

const plain = ({ id, role, scope, delegation }: AssignmentRow): RoleAssignment => ({
  id,
  role,
  scope,
  ...(delegation ? { delegation } : {}),
});

/** Not ended by anyone, and of a kind this account may hold. A wrong record gives nothing. */
export const usableAssignments = (data: Dataset, member: MemberRow) =>
  data.assignments.filter(
    (item) =>
      item.memberId === member.id && !item.revokedAt && roleFits(member.category, item.role),
  );

/** Assignments that count today: usable, and not past their last day. */
export function assignmentsInForce(data: Dataset, memberId: string, today: string) {
  const member = data.members.find((item) => item.id === memberId);
  return member ? activeAssignments(usableAssignments(data, member).map(plain), today) : [];
}

/**
 * What someone may do through roles of their own. A delegated right never counts
 * here, because it cannot be passed on, and neither does a role whose workspace is closed.
 * Rights of a closed module do count: an administrator still manages the accounts that have them.
 */
export function ownScopes(data: Dataset, userId: string, permission: string): Scope[] {
  const member = data.members.find((item) => item.userId === userId);
  if (member?.status !== 'active') return [];
  const own = usableAssignments(data, member)
    .filter((item) => !item.delegation && roleIsOpen(data, item.role))
    .map(plain);
  return resolveGrants(data.institution, own, () => false, data.roleOverrides)
    .filter((grant) => grant.permission === permission)
    .map((grant) => grant.scope);
}

/** Whether someone can use a right of their own now, over all of this place. */
export const holdsIn =
  (data: Dataset): Holds =>
  (userId, permission, scope) =>
    inModules(permission, openModules(data)) &&
    coversScope(ownScopes(data, userId, permission), scope, data.sections);

/** What roles are meant to give, whether or not their workspace is open. */
export const grantsWhenOpen = (data: Dataset, assignments: readonly RoleAssignment[]) =>
  resolveGrants(data.institution, assignments, holdsIn(data), data.roleOverrides);

/** What roles give now, with the modules that are open. */
export const grantsOf = (data: Dataset, assignments: readonly RoleAssignment[]) =>
  grantsWhenOpen(
    data,
    assignments.filter(({ role }) => roleIsOpen(data, role)),
  ).filter(({ permission }) => inModules(permission, openModules(data)));

function membershipOf(data: Dataset, member: MemberRow, today: string): Membership {
  const assignments = member.status === 'active' ? assignmentsInForce(data, member.id, today) : [];
  return {
    id: member.id,
    institutionId: institutionId(data.institution),
    institutionalId: member.institutionalId,
    title: titleOf(data, member),
    status: member.status,
    audiences: audiencesOf(assignments.filter(({ role }) => roleIsOpen(data, role))),
    assignments,
    grants: grantsOf(data, assignments),
  };
}

/** A short mark that changes whenever what this person may do changes. */
function versionOf({ membership, platform }: Omit<Session, 'accessVersion'>) {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify([
    membership?.status,
    membership?.assignments,
    membership?.grants,
    membership?.audiences,
    ...(platform ? [platform] : []),
  ])) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export const withVersion = (session: Omit<Session, 'accessVersion'>): Session => ({
  ...session,
  accessVersion: versionOf(session),
});

const sessionOf = (data: Dataset, member: MemberRow, today: string) =>
  withVersion({
    institutionId: institutionId(data.institution),
    user: data.people[member.userId]!,
    membership: membershipOf(data, member, today),
    platform: null,
  });

/** Zerosoft26 staff belong to no school, so they hold no school permission. */
const staffSessions = (slug: string) =>
  operators.map((row) =>
    withVersion({
      institutionId: institutionId(slug),
      user: { id: row.id, name: row.name },
      membership: null,
      platform: accessOf(row),
    }),
  );

/** The accounts that can sign in at one school, Zerosoft26 staff last. */
export const accountsIn = (data: Dataset, today: string): Session[] => [
  ...data.members
    .filter((member) => member.status === 'active')
    .map((member) => sessionOf(data, member, today)),
  ...staffSessions(data.institution),
];

/** People whose membership is suspended, or who have not accepted an invitation yet. */
export const inactiveIn = (data: Dataset, today: string): Session[] =>
  data.members
    .filter((member) => member.status !== 'active')
    .map((member) => sessionOf(data, member, today));

/**
 * Who a user ID is at one school. Someone known only elsewhere is still signed
 * in, but with no membership here, so nothing opens for them.
 */
export function sessionFor(
  read: (slug: string) => Dataset,
  slug: string,
  userId: string | undefined,
  today: string,
): Session | null {
  if (!userId) return null;
  const data = read(slug);
  const member = data.members.find((item) => item.userId === userId);
  if (member) return sessionOf(data, member, today);
  const staff = staffSessions(slug).find((item) => item.user.id === userId);
  if (staff) return staff;
  for (const other of institutions) {
    if (other.slug === slug) continue;
    const there = read(other.slug);
    if (there.members.some((item) => item.userId === userId)) {
      return withVersion({
        institutionId: institutionId(slug),
        user: there.people[userId]!,
        membership: null,
        platform: null,
      });
    }
  }
  return null;
}
