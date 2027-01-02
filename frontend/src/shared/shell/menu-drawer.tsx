'use client';

import { Languages, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSignOut } from '@/shared/auth/sign-out-button';
import { Avatar } from '@/design-system/components/avatar';
import { Button } from '@/design-system/components/button';
import { Disclosure } from '@/design-system/components/collapsible';
import { Drawer } from '@/design-system/components/overlay';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { isEveryday } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';
import { LanguageName, useLanguageSwitch } from './language-switch';
import { useNav } from './use-nav';
import { PlannedAreas } from './planned-areas';
import { usePersonDetails } from './use-person-details';
import { WorkspaceSwitcher } from './workspace-switcher';

export function MenuDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Shell');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const { institution, session, workspace } = useWorkspace();
  const { title } = usePersonDetails();
  const language = useLanguageSwitch();
  const { signOut, isPending, notice } = useSignOut();
  // Pages of the first group that found no place at the foot of the screen stand here alone.
  const nav = useNav();
  const single = nav
    .filter((group) => group.key === 'main')
    .flatMap((group) => group.items.filter((item) => !isEveryday(workspace, group.key, item.key)));
  const groups = nav.filter((group) => group.key !== 'main');

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={t('account')}
      closeLabel={common('close')}
    >
      <div className="flex items-center gap-3 px-5 pb-5">
        <Avatar name={localized(session.user.name)} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{localized(session.user.name)}</p>
          <p className="text-label text-ink-secondary">{title}</p>
        </div>
      </div>
      {/* In full, because the bar at the top has room for the short name only. */}
      <p className="border-t border-line px-5 py-3 text-label font-semibold wrap-anywhere">
        {localized(institution.name)}
      </p>
      {groups.length > 0 ? (
        <nav aria-label={t('mainNav')} className="border-t border-line px-3 py-3">
          {single.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.current ? 'page' : undefined}
              onClick={() => onOpenChange(false)}
              className="flex min-h-11 items-center gap-3 rounded-control px-2 font-medium aria-[current=page]:text-primary"
            >
              <item.icon
                className="size-5 shrink-0 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden
              />
              {t(`nav_${item.key}`)}
            </Link>
          ))}
          {groups.map((group) => (
            <Disclosure
              key={group.key}
              defaultOpen={group.current}
              title={
                <span className="flex items-center gap-3">
                  <group.icon
                    className="size-5 shrink-0 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  {t(`group_${group.key}`)}
                </span>
              }
              triggerClassName="px-2 font-medium"
            >
              <ul className="mb-2 ml-4.5 border-l border-line pl-3">
                {group.items.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={item.current ? 'page' : undefined}
                      onClick={() => onOpenChange(false)}
                      className="flex min-h-11 items-center rounded-control px-3 text-ink-secondary aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary"
                    >
                      {t(`nav_${item.key}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Disclosure>
          ))}
        </nav>
      ) : null}
      <div className="grid gap-4 border-t border-line px-5 py-5">
        <WorkspaceSwitcher />
        <PlannedAreas />
      </div>
      <div className="mt-auto grid gap-2 border-t border-line p-5">
        <Button
          variant="secondary"
          aria-label={t('switchLanguageLabel')}
          disabled={language.pending}
          onClick={language.switchLanguage}
        >
          <Languages aria-hidden />
          <LanguageName lang={language.next} />
        </Button>
        <Button variant="ghost" loading={isPending} onClick={signOut}>
          <LogOut aria-hidden />
          {t('signOut')}
        </Button>
        {notice}
      </div>
    </Drawer>
  );
}
