'use client';

import { useMemo } from 'react';
import { usePathname } from '@/i18n/navigation';
import { navGroupsFor } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';

/** The menu with the open page marked, in the groups the sidebar shows. */
export function useNav() {
  const { workspace, session } = useWorkspace();
  const pathname = usePathname();
  return useMemo(
    () =>
      navGroupsFor(workspace, session).map((group) => {
        const items = group.items.map((item) => ({
          ...item,
          current:
            pathname === item.href ||
            (item.key !== 'overview' && pathname.startsWith(`${item.href}/`)),
        }));
        return { ...group, items, current: items.some((item) => item.current) };
      }),
    [workspace, session, pathname],
  );
}

export type NavGroupView = ReturnType<typeof useNav>[number];
export type NavItemView = NavGroupView['items'][number];
