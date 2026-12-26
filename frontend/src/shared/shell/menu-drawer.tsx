'use client';

import { Languages, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSignOut } from '@/shared/auth/sign-out-button';
import { Avatar } from '@/design-system/components/avatar';
import { Button } from '@/design-system/components/button';
import { Drawer } from '@/design-system/components/overlay';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useLanguageSwitch } from './language-switch';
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
  const { session } = useWorkspace();
  const { title } = usePersonDetails();
  const language = useLanguageSwitch();
  const signOut = useSignOut();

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
          <span lang={language.next}>{t('switchLanguage')}</span>
        </Button>
        <Button variant="ghost" loading={signOut.isPending} onClick={() => signOut.mutate()}>
          <LogOut aria-hidden />
          {t('signOut')}
        </Button>
      </div>
    </Drawer>
  );
}
