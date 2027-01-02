import type { Institution, Session, WorkspaceId } from '@/api/types';
import { inModules } from '@/platform/access/modules';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import { isOpen } from '@/platform/saas/lifecycle';
import { grantsOf, institutionIn, withVersion } from '../data/sessions';
import { readDataset, readPlatform } from '../data/store';
import { accessOf } from './seed';
import type { PlatformData } from './types';

/**
 * The only place where what Zerosoft26 decided reaches a school: whether the institution is open,
 * which modules it has, and what each operator may do. It reads nothing of the school.
 */
const tenantBySlug = (data: PlatformData, slug: string) =>
  data.tenants.find((tenant) => tenant.slug === slug);

export const siteIsOpen = (owner: string | undefined, slug: string) => {
  const tenant = tenantBySlug(readPlatform(owner), slug);
  return !tenant || isOpen(tenant.state);
};

/** The session with the present rights of an operator, or without the membership of a closed school. */
export function gated(owner: string | undefined, slug: string, session: Session): Session {
  const data = readPlatform(owner);
  if (session.platform) {
    const row = data.operators.find((item) => item.id === session.user.id);
    return withVersion({ ...session, platform: row?.active ? accessOf(row) : null });
  }
  if (!session.membership) return session;
  const tenant = tenantBySlug(data, slug);
  if (tenant && !isOpen(tenant.state)) return withVersion({ ...session, membership: null });
  return withModules(session, owner, slug);
}

/**
 * The same person with the rights of the modules that are switched on. A role whose workspace is
 * closed gives nothing. The roles themselves stay in the session, because they still exist.
 */
function withModules(session: Session, owner: string | undefined, slug: string): Session {
  const membership = session.membership!;
  const enabled = modulesIn(owner, slug);
  const open = membership.assignments.filter(({ role }) => enabled.includes(workspaceOfRole[role]));
  const given =
    open.length === membership.assignments.length
      ? membership.grants
      : grantsOf(readDataset(owner, slug), open);
  const grants = given.filter(({ permission }) => inModules(permission, enabled));
  return grants.length === membership.grants.length
    ? session
    : withVersion({ ...session, membership: { ...membership, grants } });
}

/** The modules that are open at a school: part of its plan, and switched on by the school. */
export const modulesIn = (owner: string | undefined, slug: string): readonly WorkspaceId[] =>
  entitled(owner, institutionIn(readDataset(owner, slug))).enabledWorkspaces;

/** The modules a school switched on, as far as it is entitled to them. */
export function entitled(owner: string | undefined, institution: Institution): Institution {
  const tenant = tenantBySlug(readPlatform(owner), institution.slug);
  if (!tenant) return institution;
  return {
    ...institution,
    enabledWorkspaces: institution.enabledWorkspaces.filter((id) => tenant.modules.includes(id)),
    ...(tenant.configuration.whiteLabel ? { whiteLabel: true } : {}),
  };
}

/**
 * What anybody can read about a school without an account: its name, colours and language. The only
 * thing of a school that a page of Zerosoft26 may ask for.
 */
export const publicRecord = (owner: string | undefined, slug: string) =>
  institutionIn(readDataset(owner, slug));
