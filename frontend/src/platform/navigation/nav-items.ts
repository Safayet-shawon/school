import { Inbox, LayoutDashboard, Megaphone, type LucideIcon } from 'lucide-react';
import { can, type Permission } from '../access/permissions';
import type { WorkspaceDefinition } from './workspaces';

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
  slugs?: readonly string[];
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

export function navItemsFor(workspace: WorkspaceDefinition): NavItem[] {
  return rules
    .filter((rule) => !rule.permission || can(workspace.role, rule.permission))
    .filter((rule) => !rule.slugs || rule.slugs.includes(workspace.slug))
    .map(({ key, path, icon }) => ({ key, icon, href: `/${workspace.slug}${path}` }));
}
