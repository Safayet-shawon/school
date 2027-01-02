'use client';

import { useMemo } from 'react';
import { usePathname } from '@/i18n/navigation';
import { navGroupsFor } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';

/** The menu with the open page marked, in the groups the sidebar shows. */
export function useNav() {
  const { workspace, session, institution } = useWorkspace();
  const pathname = usePathname();
  return useMemo(() => {
    const groups = navGroupsFor(workspace, session, institution);
    // Pages can lie under one another, so the longest address that fits is the open one.
    const open = groups
      .flatMap(({ items }) => items)
      .filter(
        ({ key, href }) =>
          pathname === href || (key !== 'overview' && pathname.startsWith(`${href}/`)),
      )
      .sort((a, b) => b.href.length - a.href.length)[0];
    return groups.map((group) => {
      const items = group.items.map((item) => ({ ...item, current: item.key === open?.key }));
      return { ...group, items, current: items.some((item) => item.current) };
    });
  }, [workspace, session, institution, pathname]);
}

export type NavGroupView = ReturnType<typeof useNav>[number];
export type NavItemView = NavGroupView['items'][number];
