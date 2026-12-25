'use client';

import { usePathname } from '@/i18n/navigation';
import { navItemsFor } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';

export function useNav() {
  const { workspace } = useWorkspace();
  const pathname = usePathname();
  return navItemsFor(workspace).map((item) => ({
    ...item,
    current: item.key === 'overview' ? pathname === item.href : pathname.startsWith(item.href),
  }));
}
