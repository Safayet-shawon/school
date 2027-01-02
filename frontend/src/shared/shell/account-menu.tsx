'use client';

import { ChevronDown, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSignOut } from '@/shared/auth/sign-out-button';
import { Avatar } from '@/design-system/components/avatar';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/design-system/components/menu';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useWorkspace } from '@/platform/workspace-context';
import { usePersonDetails } from './use-person-details';
import { useOwnWorkspaces } from './workspace-switcher';

export function AccountMenu() {
  const t = useTranslations('Shell');
  const names = useTranslations('WorkspaceNames');
  const localized = useLocalized();
  const router = useRouter();
  const { signOut, notice } = useSignOut();
  const { session, workspace } = useWorkspace();
  const person = usePersonDetails();
  const own = useOwnWorkspaces();
  const name = localized(session.user.name);

  return (
    <>
      <Menu>
        <MenuTrigger className="flex h-11 items-center gap-2 rounded-control px-1.5 transition-colors hover:bg-sunken">
          <Avatar name={name} size="sm" />
          <span className="sr-only">{t('account')}</span>
          <span className="sr-only xl:not-sr-only">
            <span className="block max-w-36 truncate text-label font-semibold">{name}</span>
          </span>
          <ChevronDown className="size-4 text-ink-muted" aria-hidden />
        </MenuTrigger>
        <MenuContent align="end" className="w-72">
          <div className="px-3 pt-2 pb-3">
            <p className="font-semibold">{name}</p>
            <p className="text-label text-ink-secondary">{person.title}</p>
            <p className="text-caption text-ink-muted">{person.id}</p>
          </div>
          {own.length > 1 ? (
            <>
              <MenuSeparator />
              <MenuLabel>{t('switchWorkspace')}</MenuLabel>
              <MenuRadioGroup
                value={workspace.slug}
                onValueChange={(slug) => router.push(`/${slug}`)}
              >
                {own.map((item) => (
                  <MenuRadioItem key={item.slug} value={item.slug}>
                    {names(item.slug)}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </>
          ) : null}
          <MenuSeparator />
          <MenuItem icon={LogOut} onSelect={signOut}>
            {t('signOut')}
          </MenuItem>
        </MenuContent>
      </Menu>
      {notice}
    </>
  );
}
