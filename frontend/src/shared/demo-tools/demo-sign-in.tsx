'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LoginRequest } from '@/api/types';
import { Select } from '@/design-system/components/select';
import { useLocalized } from '@/i18n/localized';
import { demoPassword, demoRecoveryCode } from '@/mocks/fixtures/credentials';
import { useDemoAccounts } from './use-demo-accounts';

const box = 'rounded-control border border-dashed border-line-strong p-4';

export function DemoSignIn({ onPick }: { onPick: (values: LoginRequest) => void }) {
  const t = useTranslations('Demo');
  const localized = useLocalized();
  const accounts = useDemoAccounts();
  return (
    <section aria-label={t('fillTitle')} className={`${box} mt-8`}>
      <p className="flex items-center gap-2 text-label font-semibold">
        <FlaskConical className="size-4 text-ink-muted" aria-hidden />
        {t('fillTitle')}
      </p>
      <p className="mt-0.5 mb-3 text-caption text-ink-secondary">{t('fillBody')}</p>
      <Select
        aria-label={t('account')}
        placeholder={t('account')}
        options={accounts.map((account) => ({
          value: account.signInId,
          label: localized(account.title),
          detail: `${localized(account.name)}, ${account.signInId}`,
        }))}
        onValueChange={(institutionalId) => onPick({ institutionalId, password: demoPassword })}
      />
    </section>
  );
}

export function DemoRecoveryHint() {
  const t = useTranslations('Demo');
  return (
    <p className={`${box} py-2.5 text-label`}>{t('recoveryHint', { code: demoRecoveryCode })}</p>
  );
}
