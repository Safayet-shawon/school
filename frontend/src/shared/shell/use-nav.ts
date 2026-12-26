'use client';

import { usePathname } from '@/i18n/navigation';
import { navItemsFor } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';

export function useNav() {
  const { workspace, session } = useWorkspace();
  const pathname = usePathname();
  return navItemsFor(workspace, session).map((item) => ({
    ...item,
    current: item.key === 'overview' ? pathname === item.href : pathname.startsWith(item.href),
  }));
}
