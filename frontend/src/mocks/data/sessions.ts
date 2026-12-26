import type {
  Institution,
  LocalizedText,
  Membership,
  PlatformAccess,
  RoleAssignment,
  Scope,
  Session,
} from '@/api/types';
import { coversScope } from '@/platform/access/scopes';
import { activeAssignments, audiencesOf, resolveGrants, roleFits, type Holds } from '../access';
import { institutions } from '../fixtures/institutions';
import { titleOf } from './students';
import type { AssignmentRow, Dataset, MemberRow } from './types';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

/** Zerosoft26 staff belong to no school, so they hold no school permission. */
const platformStaff: { id: string; name: LocalizedText; access: PlatformAccess }[] = [
  {
    id: 'usr_platform',
    name: text('Imran Hossain', 'ইমরান হোসেন'),
    access: {
      staffId: 'ZS-0001',
      title: text('Zerosoft26 operations', 'জিরোসফট২৬ অপারেশনস'),
      permissions: ['platform.institutions.view', 'platform.billing.view'],
    },
  },
];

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
 * here, because it cannot be passed on.
 */
export function ownScopes(data: Dataset, userId: string, permission: string): Scope[] {
  const member = data.members.find((item) => item.userId === userId);
  if (member?.status !== 'active') return [];
  const own = usableAssignments(data, member)
    .filter((item) => !item.delegation)
    .map(plain);
  return resolveGrants(data.institution, own, () => false, data.roleOverrides)
    .filter((grant) => grant.permission === permission)
    .map((grant) => grant.scope);
}

export const holdsIn =
  (data: Dataset): Holds =>
  (userId, permission, scope) =>
    coversScope(ownScopes(data, userId, permission), scope, data.sections);

export const grantsOf = (data: Dataset, assignments: readonly RoleAssignment[]) =>
  resolveGrants(data.institution, assignments, holdsIn(data), data.roleOverrides);

function membershipOf(data: Dataset, member: MemberRow, today: string): Membership {
  const assignments = member.status === 'active' ? assignmentsInForce(data, member.id, today) : [];
  return {
    id: member.id,
    institutionId: institutionId(data.institution),
    institutionalId: member.institutionalId,
    title: titleOf(data, member),
    status: member.status,
    audiences: audiencesOf(assignments),
    assignments,
    grants: grantsOf(data, assignments),
  };
}

/** A short mark that changes whenever what this person may do changes. */
function versionOf(membership: Membership | null) {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify([
    membership?.status,
    membership?.assignments,
    membership?.grants,
  ])) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const withVersion = (session: Omit<Session, 'accessVersion'>): Session => ({
  ...session,
  accessVersion: versionOf(session.membership ?? null),
});

const sessionOf = (data: Dataset, member: MemberRow, today: string) =>
  withVersion({
    institutionId: institutionId(data.institution),
    user: data.people[member.userId]!,
    membership: membershipOf(data, member, today),
    platform: null,
  });

const staffSessions = (slug: string) =>
  platformStaff.map(({ id, name, access }) =>
    withVersion({
      institutionId: institutionId(slug),
      user: { id, name },
      membership: null,
      platform: access,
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
