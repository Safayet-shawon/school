'use client';

import { FlaskConical } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/design-system/components/menu';
import { Select } from '@/design-system/components/select';
import { demoCookies, networkConditions, readDemoCookie, setDemoCookie } from '@/config/demo';
import { Link } from '@/i18n/navigation';
import { useLocalized } from '@/i18n/localized';
import { demoAccounts } from '@/mocks/fixtures/accounts';
import { findInstitution, institutions } from '@/mocks/fixtures/institutions';
import { homePath } from '@/platform/session/client';
import { useWorkspace } from '@/platform/workspace-context';

/** Review aid. It is compiled out unless NEXT_PUBLIC_DEMO_TOOLS is "true". */
export function DemoPanel() {
  const t = useTranslations('Demo');
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="secondary"
          aria-label={t('panelTitle')}
          className="border-dashed border-line-strong px-3"
        >
          <FlaskConical aria-hidden />
          <span className="hidden sm:inline">{t('label')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t('panelTitle')}
        className="gap-4 overflow-y-auto p-5"
      >
        <div>
          <p className="font-semibold">{t('panelTitle')}</p>
          <p className="text-caption text-ink-secondary">{t('panelBody')}</p>
        </div>
        <DemoControls />
      </PopoverContent>
    </Popover>
  );
}

function DemoControls() {
  const t = useTranslations('Demo');
  const locale = useLocale();
  const localized = useLocalized();
  const { institution, session } = useWorkspace();

  /** A full load drops every cached record, as a real change of account must. */
  const openAt = (path: string) => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/${locale}${path}`);
  };

  const accounts = demoAccounts.filter(({ roles }) =>
    institution.enabledWorkspaces.includes(roles[0]!),
  );

  return (
    <>
      <Field label={t('account')}>
        <Select
          value={session.user.id}
          options={accounts.map(({ user }) => ({
            value: user.id,
            label: localized(user.title),
            detail: localized(user.name),
          }))}
          onValueChange={(id) => {
            const account = demoAccounts.find((item) => item.user.id === id)!;
            setDemoCookie(demoCookies.account, id);
            openAt(homePath(account));
          }}
        />
      </Field>
      <Field label={t('school')}>
        <Select
          value={institution.slug}
          options={institutions.map((item) => ({ value: item.slug, label: localized(item.name) }))}
          onValueChange={(slug) => {
            setDemoCookie(demoCookies.tenant, slug);
            const next = findInstitution(slug);
            const keeps = next.enabledWorkspaces.includes(session.roles[0]!);
            if (!keeps) setDemoCookie(demoCookies.account, demoAccounts[0]!.user.id);
            openAt(homePath(keeps ? session : demoAccounts[0]!));
          }}
        />
      </Field>
      <Field label={t('network')}>
        <Select
          defaultValue={readDemoCookie(demoCookies.network) ?? 'normal'}
          options={networkConditions.map((value) => ({ value, label: t(`network_${value}`) }))}
          onValueChange={(value) => {
            setDemoCookie(demoCookies.network, value);
            window.location.reload();
          }}
        />
      </Field>
      <ul className="grid gap-1 border-t border-line pt-3">
        {(
          [
            ['/dev/components', 'components'],
            ['/session-expired', 'sessionExpired'],
            ['/unauthorized', 'unauthorized'],
          ] as const
        ).map(([href, key]) => (
          <li key={key}>
            <Link
              href={href}
              className="flex min-h-10 items-center rounded-control px-2 text-label font-medium text-primary hover:bg-primary-soft"
            >
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
