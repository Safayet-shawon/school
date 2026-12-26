'use client';

import { ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@/design-system/components/menu';
import { useRouter } from '@/i18n/navigation';
import { workspacesFor } from '@/platform/navigation/workspaces';
import { useWorkspace } from '@/platform/workspace-context';

/** The workspaces this person holds a role in and this institution has turned on. */
export function useOwnWorkspaces() {
  const { institution, session } = useWorkspace();
  return workspacesFor(session, institution);
}

export function WorkspaceSwitcher() {
  const t = useTranslations('Shell');
  const names = useTranslations('WorkspaceNames');
  const router = useRouter();
  const { workspace } = useWorkspace();
  const own = useOwnWorkspaces();

  const name = (
    <span className="min-w-0 text-left">
      <span className="block text-caption text-ink-muted">{t('workspace')}</span>
      <span className="block truncate text-label font-semibold">{names(workspace.slug)}</span>
    </span>
  );

  if (own.length < 2) return <div className="px-3 py-1">{name}</div>;

  return (
    <Menu>
      <MenuTrigger className="flex w-full items-center justify-between gap-2 rounded-control border border-line px-3 py-2 transition-colors hover:border-primary-line hover:bg-primary-soft">
        {name}
        <ChevronsUpDown className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
      </MenuTrigger>
      <MenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
        <MenuLabel>{t('switchWorkspace')}</MenuLabel>
        <MenuRadioGroup value={workspace.slug} onValueChange={(slug) => router.push(`/${slug}`)}>
          {own.map((item) => (
            <MenuRadioItem key={item.slug} value={item.slug}>
              {names(item.slug)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
