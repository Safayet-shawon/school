import { Inbox, LayoutDashboard, Megaphone, type LucideIcon } from 'lucide-react';
import type { AppNotification, Permission, Session } from '@/api/types';
import { canEverywhere } from '../access/permissions';
import type { WorkspaceDefinition, WorkspaceSlug } from './workspaces';

export type NavKey = 'overview' | 'approvals' | 'notices';

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
}

interface NavRule {
  key: NavKey;
  path: string;
  icon: LucideIcon;
  permission?: Permission;
  /** Limits a page to workspaces that actually have a route for it. */
  slugs?: readonly WorkspaceSlug[];
}

const rules: readonly NavRule[] = [
  { key: 'overview', path: '', icon: LayoutDashboard },
  {
    key: 'approvals',
    path: '/approvals',
    icon: Inbox,
    permission: 'approvals.view',
    slugs: ['admin'],
  },
  { key: 'notices', path: '/notices', icon: Megaphone, permission: 'notices.view' },
];

export function navItemsFor(workspace: WorkspaceDefinition, session: Session): NavItem[] {
  return (
    rules
      // The platform workspace is not part of a school, so school pages never appear in it.
      .filter((rule) => workspace.slug !== 'platform' || !rule.permission)
      .filter((rule) => !rule.permission || canEverywhere(session, rule.permission))
      .filter((rule) => !rule.slugs || rule.slugs.includes(workspace.slug))
      .map(({ key, path, icon }) => ({ key, icon, href: `/${workspace.slug}${path}` }))
  );
}

/** Finds the page a notification is about, in another of the person's workspaces if need be. */
export function pathForTarget(
  target: AppNotification['target'],
  current: WorkspaceDefinition,
  own: readonly WorkspaceDefinition[],
  session: Session,
): string {
  for (const workspace of [current, ...own]) {
    const item = navItemsFor(workspace, session).find(({ key }) => key === target);
    if (item) return item.href;
  }
  return `/${current.slug}`;
}
