import type { Institution, Session } from '@/api/types';
import { isOpen } from '@/platform/saas/lifecycle';
import { institutionIn, withVersion } from '../data/sessions';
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
  const tenant = tenantBySlug(data, slug);
  return !session.membership || !tenant || isOpen(tenant.state)
    ? session
    : withVersion({ ...session, membership: null });
}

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
