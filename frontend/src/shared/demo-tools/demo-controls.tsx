'use client';

import { RotateCcw } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { demoCookies, networkConditions, readDemoCookie, setDemoCookie } from '@/config/demo';
import { Link } from '@/i18n/navigation';
import { useLocalized } from '@/i18n/localized';
import { accountsAt, titleOf } from '@/mocks/fixtures/accounts';
import { institutions } from '@/mocks/fixtures/institutions';
import { homePath } from '@/platform/session/client';
import { useWorkspace } from '@/platform/workspace-context';

export function DemoControls() {
  const t = useTranslations('Demo');
  const locale = useLocale();
  const localized = useLocalized();
  const { institution, session } = useWorkspace();

  /** A full load drops every cached record, as a real change of account must. */
  const openAt = (path: string) => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/${locale}${path}`);
  };

  const accounts = accountsAt(institution.slug);

  return (
    <>
      <Field label={t('account')}>
        <Select
          value={session.user.id}
          options={accounts.map((account) => ({
            value: account.user.id,
            label: localized(titleOf(account)),
            detail: localized(account.user.name),
          }))}
          onValueChange={(id) => {
            const account = accounts.find((item) => item.user.id === id)!;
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
            // Someone who works at both schools stays signed in. Anyone else becomes its administrator.
            const there = accountsAt(slug);
            const next = there.find((item) => item.user.id === session.user.id) ?? there[0]!;
            setDemoCookie(demoCookies.account, next.user.id);
            openAt(homePath(next));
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
      <ResetData />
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

/** Asks once more in place, because a dialog would close the panel it opened from. */
function ResetData() {
  const t = useTranslations('Demo');
  const common = useTranslations('Common');
  const states = useTranslations('States');
  const [step, setStep] = useState<'idle' | 'asking' | 'busy' | 'failed'>('idle');

  const reset = async () => {
    setStep('busy');
    try {
      const response = await fetch('/api/demo/reset', { method: 'POST' });
      if (!response.ok) throw new Error(response.statusText);
      window.location.reload();
    } catch {
      setStep('failed');
    }
  };

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <p className="text-caption text-ink-secondary">{t('resetNote')}</p>
      {step === 'idle' ? (
        <Button variant="secondary" onClick={() => setStep('asking')}>
          <RotateCcw aria-hidden />
          {t('reset')}
        </Button>
      ) : (
        <div role="group" aria-label={t('reset')} className="grid gap-2">
          <p role="alert" className="text-label font-medium">
            {step === 'failed' ? states('errorTitle') : t('resetBody')}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setStep('idle')}>
              {common('cancel')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              autoFocus
              loading={step === 'busy'}
              onClick={reset}
            >
              {t('resetConfirm')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
